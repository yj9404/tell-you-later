"""SQL. 편지 내용·링크는 다루지 않는다."""

from dataclasses import dataclass
from datetime import datetime

from psycopg import AsyncConnection

MAX_PENDING_PER_USER = 300


@dataclass(frozen=True)
class Due:
    id: int
    anon_key_enc: str
    ref: str
    open_at: datetime
    attempts: int


async def pending_count(conn: AsyncConnection, user_hash: str) -> int:
    cur = await conn.execute("SELECT count(*) FROM reminder WHERE user_hash = %s", (user_hash,))
    return (await cur.fetchone())[0]


async def upsert(
    conn: AsyncConnection, user_hash: str, sealed: str, ref: str, open_at: datetime
) -> bool:
    """새로 넣었으면 True, 있던 것을 고쳤으면 False."""
    cur = await conn.execute(
        """
        INSERT INTO reminder (user_hash, anon_key_enc, ref, open_at) VALUES (%s, %s, %s, %s)
        ON CONFLICT (user_hash, ref) DO UPDATE
            SET open_at = EXCLUDED.open_at, anon_key_enc = EXCLUDED.anon_key_enc, attempts = 0, next_try_at = NULL
        RETURNING (xmax = 0)
        """,
        (user_hash, sealed, ref, open_at),
    )
    inserted = bool((await cur.fetchone())[0])
    if inserted:
        await bump(conn, "registered")
    return inserted


async def delete(conn: AsyncConnection, user_hash: str, ref: str) -> None:
    await conn.execute("DELETE FROM reminder WHERE user_hash = %s AND ref = %s", (user_hash, ref))


async def claim_due(conn: AsyncConnection, limit: int) -> list[Due]:
    """보낼 차례인 알림. 같은 트랜잭션 안에서 처리해야 다른 프로세스와 겹치지 않는다."""
    cur = await conn.execute(
        """
        SELECT id, anon_key_enc, ref, open_at, attempts FROM reminder
        WHERE open_at <= now() AND (next_try_at IS NULL OR next_try_at <= now())
        ORDER BY open_at
        LIMIT %s
        FOR UPDATE SKIP LOCKED
        """,
        (limit,),
    )
    return [Due(*row) for row in await cur.fetchall()]


async def done(conn: AsyncConnection, reminder_id: int, outcome: str) -> None:
    await conn.execute("DELETE FROM reminder WHERE id = %s", (reminder_id,))
    await bump(conn, outcome)


async def retry_later(conn: AsyncConnection, reminder_id: int, seconds: int) -> None:
    await conn.execute(
        "UPDATE reminder SET attempts = attempts + 1, next_try_at = now() + make_interval(secs => %s) WHERE id = %s",
        (seconds, reminder_id),
    )


async def bump(conn: AsyncConnection, column: str) -> None:
    assert column in ("registered", "sent", "failed")
    await conn.execute(
        f"""
        INSERT INTO push_stat (day, {column}) VALUES ((now() AT TIME ZONE 'Asia/Seoul')::date, 1)
        ON CONFLICT (day) DO UPDATE SET {column} = push_stat.{column} + 1
        """
    )
