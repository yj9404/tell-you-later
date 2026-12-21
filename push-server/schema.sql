-- 열리는 날 알림. 편지 내용·링크는 저장하지 않는다.
-- ref: 기기에서 만든 무작위 id(알림을 누르면 기기 편지함에서 이 id로 편지를 찾는다)
-- user_hash: HMAC-SHA256(anonKey). 같은 사용자의 중복 신청·삭제 확인용
-- anon_key_enc: 발송 헤더(x-anon-key)에 넣을 익명 사용자 키를 AES-GCM으로 암호화한 값
CREATE TABLE IF NOT EXISTS reminder (
    id BIGSERIAL PRIMARY KEY,
    user_hash TEXT NOT NULL,
    anon_key_enc TEXT NOT NULL,
    ref TEXT NOT NULL,
    open_at TIMESTAMPTZ NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    next_try_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_hash, ref)
);
CREATE INDEX IF NOT EXISTS reminder_due ON reminder (open_at);

-- 하루 단위 집계(대시보드용). 누가 받았는지는 남기지 않는다.
CREATE TABLE IF NOT EXISTS push_stat (
    day DATE PRIMARY KEY,
    registered INT NOT NULL DEFAULT 0,
    sent INT NOT NULL DEFAULT 0,
    failed INT NOT NULL DEFAULT 0
);
