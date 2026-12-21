"""할 말이 있는데 나중에 할게 미니앱의 열리는 날 알림 서버.

받는 것: 일회용 코드(authCode, 익명 사용자 키로 바꾼다), 기기에서 만든 무작위 id, 여는 시각.
편지 내용·링크·이름은 받지 않는다. 알림을 보내면 그 행을 지운다.
"""

import asyncio
import contextlib
import logging
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field

from app import store
from app.config import Settings, get_settings
from app.crypto import DataKey
from app.toss import ExchangeError, TossClient, make_client
from app.worker import loop

log = logging.getLogger("push")

REF = re.compile(r"^[a-z0-9]{8,32}$")
SCHEMA = Path(__file__).resolve().parent.parent / "schema.sql"
MIN_LEAD = timedelta(seconds=30)
MAX_LEAD = timedelta(days=366 * 30)


class ReminderBody(BaseModel):
    authCode: str = Field(min_length=1, max_length=1024)  # noqa: N815
    id: str = Field(min_length=8, max_length=32)
    openAt: int  # noqa: N815  unix 초


class AuthBody(BaseModel):
    authCode: str = Field(min_length=1, max_length=1024)  # noqa: N815


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = settings
        app.state.key = (
            DataKey(settings.data_key.get_secret_value())
            if settings.data_key.get_secret_value()
            else None
        )
        made = make_client(settings)
        app.state.toss, http = made if made else (None, None)
        app.state.pool = None
        worker = None
        dsn = settings.database_url.get_secret_value()
        if dsn:
            pool = AsyncConnectionPool(
                dsn, min_size=1, max_size=5, open=False, kwargs={"autocommit": True}
            )
            await pool.open()
            async with pool.connection() as conn:
                await conn.execute(SCHEMA.read_text())
            app.state.pool = pool
            if app.state.toss and app.state.key and settings.push_template_code:
                worker = asyncio.create_task(
                    loop(
                        pool,
                        app.state.toss,
                        app.state.key,
                        settings.push_template_code,
                        settings.worker_interval,
                    )
                )
            else:
                log.warning(
                    "worker off: mtls=%s key=%s template=%s",
                    bool(app.state.toss),
                    bool(app.state.key),
                    bool(settings.push_template_code),
                )
        yield
        if worker:
            worker.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await worker
        if app.state.pool:
            await app.state.pool.close()
        if http:
            await http.aclose()

    app = FastAPI(title="tell-you-later-push", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["POST", "DELETE"],
        allow_headers=["Content-Type"],
    )

    @app.get("/healthz")
    async def healthz(request: Request) -> dict[str, Any]:
        s = request.app.state
        return {
            "ok": True,
            "commit": settings.commit,
            "db": s.pool is not None,
            "mtls": s.toss is not None,
            "template": bool(settings.push_template_code),
        }

    async def user_of(request: Request, auth_code: str) -> tuple[str, str]:
        s = request.app.state
        toss: TossClient | None = s.toss
        if toss is None or s.key is None or s.pool is None:
            raise HTTPException(status_code=503, detail="not configured")
        try:
            anon_key = await toss.exchange(auth_code)
        except ExchangeError as exc:
            raise HTTPException(status_code=exc.status, detail=exc.detail) from None
        key: DataKey = s.key
        return key.user_hash(anon_key), key.seal(anon_key)

    @app.post("/api/v1/reminders", status_code=204)
    async def add_reminder(request: Request, body: ReminderBody) -> None:
        if not REF.match(body.id):
            raise HTTPException(status_code=400, detail="bad id")
        open_at = datetime.fromtimestamp(body.openAt, UTC)
        now = datetime.now(UTC)
        if not (now + MIN_LEAD <= open_at <= now + MAX_LEAD):
            raise HTTPException(status_code=400, detail="openAt out of range")
        user_hash, sealed = await user_of(request, body.authCode)
        async with request.app.state.pool.connection() as conn, conn.transaction():
            if await store.pending_count(conn, user_hash) >= store.MAX_PENDING_PER_USER:
                raise HTTPException(status_code=429, detail="too many reminders")
            await store.upsert(conn, user_hash, sealed, body.id, open_at)

    @app.delete("/api/v1/reminders/{ref}", status_code=204)
    async def remove_reminder(request: Request, ref: str, body: AuthBody) -> None:
        if not REF.match(ref):
            raise HTTPException(status_code=400, detail="bad id")
        user_hash, _ = await user_of(request, body.authCode)
        async with request.app.state.pool.connection() as conn:
            await store.delete(conn, user_hash, ref)

    return app
