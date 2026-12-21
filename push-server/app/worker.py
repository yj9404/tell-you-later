"""발송 루프. 여는 시각이 지난 알림을 보내고 지운다."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta

from psycopg_pool import AsyncConnectionPool

from app import store
from app.crypto import DataKey
from app.toss import TossClient

log = logging.getLogger(__name__)

BATCH = 200
MAX_ATTEMPTS = 6
# 서버가 오래 멈춰 있었으면, 하루 넘게 지난 알림은 보내지 않는다(이미 열렸고 늦은 알림은 의미가 없다).
STALE_AFTER = timedelta(hours=24)
# 사용자 식별키별 분당 10회 한도를 넘지 않도록 동시에 너무 많이 보내지 않는다.
CONCURRENCY = 8


def backoff_seconds(attempts: int) -> int:
    return min(60 * 2**attempts, 3600)


async def run_once(
    pool: AsyncConnectionPool, client: TossClient, key: DataKey, template: str
) -> int:
    """한 번 돈다. 처리한 건수를 돌려준다."""
    now = datetime.now(UTC)
    async with pool.connection() as conn, conn.transaction():
        due = await store.claim_due(conn, BATCH)
        if not due:
            return 0
        sem = asyncio.Semaphore(CONCURRENCY)

        async def send(item: store.Due):
            if now - item.open_at > STALE_AFTER:
                return item, None
            async with sem:
                return item, await client.send(
                    key.open(item.anon_key_enc), template, {"id": item.ref}
                )

        for item, result in await asyncio.gather(*(send(d) for d in due)):
            if result is None:
                await store.done(conn, item.id, "failed")
                log.info("dropped stale reminder %d", item.id)
            elif result.ok:
                await store.done(conn, item.id, "sent")
            elif result.retry and item.attempts + 1 < MAX_ATTEMPTS:
                await store.retry_later(conn, item.id, backoff_seconds(item.attempts))
            else:
                await store.done(conn, item.id, "failed")
                log.warning("gave up reminder %d: %s", item.id, result.code)
        return len(due)


async def loop(
    pool: AsyncConnectionPool, client: TossClient, key: DataKey, template: str, interval: float
) -> None:
    while True:
        try:
            n = await run_once(pool, client, key, template)
            if n:
                log.info("processed %d reminders", n)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("worker error")
        await asyncio.sleep(interval)
