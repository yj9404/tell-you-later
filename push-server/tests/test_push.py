import asyncio
import base64
import os
import time
from datetime import UTC, datetime, timedelta

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg_pool import AsyncConnectionPool
from pydantic import SecretStr

from app.config import Settings
from app.crypto import DataKey
from app.main import create_app
from app.toss import ExchangeError, SendResult
from app.worker import run_once

DSN = os.environ.get("TEST_DATABASE_URL", "")
KEY_B64 = base64.b64encode(b"k" * 32).decode()
needs_db = pytest.mark.skipif(not DSN, reason="TEST_DATABASE_URL not set")


def test_seal_roundtrip_and_hash_stable():
    key = DataKey(KEY_B64)
    sealed = key.seal("anon-123")
    assert key.open(sealed) == "anon-123"
    assert key.seal("anon-123") != sealed  # nonce가 매번 다르다
    assert key.user_hash("anon-123") == DataKey(KEY_B64).user_hash("anon-123")
    assert "anon-123" not in sealed


class FakeToss:
    def __init__(self, results=None):
        self.sent: list[tuple[str, str, dict]] = []
        self.results = list(results or [])

    async def exchange(self, code: str) -> str:
        if code == "bad":
            raise ExchangeError(401, "invalid")
        return f"anon-{code}"

    async def send(self, anon_key, template, context):
        self.sent.append((anon_key, template, context))
        return self.results.pop(0) if self.results else SendResult(True, False)


@pytest.fixture
def db():
    with psycopg.connect(DSN, autocommit=True) as conn:
        conn.execute("DROP TABLE IF EXISTS reminder, push_stat")
    yield DSN


def make_client(dsn: str):
    settings = Settings(
        database_url=SecretStr(dsn),
        data_key=SecretStr(KEY_B64),
        push_template_code="tell-you-later-open",
    )
    app = create_app(settings)
    return app


@needs_db
def test_register_update_delete(db):
    app = make_client(db)
    with TestClient(app) as client:
        app.state.toss = FakeToss()
        open_at = int(time.time()) + 3600
        r = client.post(
            "/api/v1/reminders", json={"authCode": "u1", "id": "abcd1234ef", "openAt": open_at}
        )
        assert r.status_code == 204
        # 같은 id는 시각만 바뀐다
        r = client.post(
            "/api/v1/reminders", json={"authCode": "u1", "id": "abcd1234ef", "openAt": open_at + 60}
        )
        assert r.status_code == 204
        with psycopg.connect(db) as conn:
            rows = conn.execute("SELECT ref, open_at, anon_key_enc FROM reminder").fetchall()
            assert len(rows) == 1 and rows[0][0] == "abcd1234ef"
            assert int(rows[0][1].timestamp()) == open_at + 60
            assert "anon-u1" not in rows[0][2]
            assert conn.execute("SELECT registered FROM push_stat").fetchone()[0] == 1
        # 다른 사용자는 지우지 못한다
        assert (
            client.request(
                "DELETE", "/api/v1/reminders/abcd1234ef", json={"authCode": "u2"}
            ).status_code
            == 204
        )
        with psycopg.connect(db) as conn:
            assert conn.execute("SELECT count(*) FROM reminder").fetchone()[0] == 1
        assert (
            client.request(
                "DELETE", "/api/v1/reminders/abcd1234ef", json={"authCode": "u1"}
            ).status_code
            == 204
        )
        with psycopg.connect(db) as conn:
            assert conn.execute("SELECT count(*) FROM reminder").fetchone()[0] == 0


@needs_db
def test_rejects_bad_input(db):
    app = make_client(db)
    with TestClient(app) as client:
        app.state.toss = FakeToss()
        now = int(time.time())
        assert client.post(
            "/api/v1/reminders", json={"authCode": "u", "id": "ABC/../x1", "openAt": now + 3600}
        ).status_code in (400, 422)
        assert (
            client.post(
                "/api/v1/reminders", json={"authCode": "u", "id": "abcd1234ef", "openAt": now - 10}
            ).status_code
            == 400
        )
        assert (
            client.post(
                "/api/v1/reminders",
                json={"authCode": "bad", "id": "abcd1234ef", "openAt": now + 3600},
            ).status_code
            == 401
        )


def test_not_configured_returns_503():
    app = create_app(Settings())
    with TestClient(app) as client:
        r = client.post(
            "/api/v1/reminders",
            json={"authCode": "u", "id": "abcd1234ef", "openAt": int(time.time()) + 3600},
        )
        assert r.status_code == 503
        assert client.get("/healthz").json()["db"] is False


@needs_db
def test_worker_sends_due_and_deletes(db):
    key = DataKey(KEY_B64)

    async def scenario():
        pool = AsyncConnectionPool(db, open=False, kwargs={"autocommit": True})
        await pool.open()
        async with pool.connection() as conn:
            from app.main import SCHEMA

            await conn.execute(SCHEMA.read_text())
            now = datetime.now(UTC)
            for ref, at in (
                ("due0000001", now - timedelta(seconds=5)),
                ("later00001", now + timedelta(hours=1)),
                ("stale00001", now - timedelta(days=2)),
                ("retry00001", now - timedelta(seconds=1)),
            ):
                await conn.execute(
                    "INSERT INTO reminder (user_hash, anon_key_enc, ref, open_at) VALUES (%s, %s, %s, %s)",
                    (key.user_hash(ref), key.seal(f"anon-{ref}"), ref, at),
                )
        # due0000001은 성공, retry00001은 한도 초과(다시 시도). open_at 순서: stale, due, retry
        toss = FakeToss([SendResult(True, False), SendResult(False, True, "4095")])
        n = await run_once(pool, toss, key, "tell-you-later-open")
        async with pool.connection() as conn:
            left = {
                r[0]: r[1]
                for r in await (await conn.execute("SELECT ref, attempts FROM reminder")).fetchall()
            }
            stat = await (await conn.execute("SELECT sent, failed FROM push_stat")).fetchone()
        await pool.close()
        return n, toss.sent, left, stat

    n, sent, left, stat = asyncio.run(scenario())
    assert n == 3
    assert [s[2]["id"] for s in sent] == ["due0000001", "retry00001"]
    assert sent[0][0] == "anon-due0000001" and sent[0][1] == "tell-you-later-open"
    assert left == {"later00001": 0, "retry00001": 1}
    assert stat == (1, 1)  # sent 1, stale 1 dropped as failed
