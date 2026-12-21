# 알림 서버 (push-server)

토스 미니앱판(`../toss`)의 "열리는 날 알림". FastAPI + Postgres, Railway.
편지 내용·링크·이름은 받지 않는다. 받는 것은 토스 일회용 코드, 기기에서 만든 무작위 id, 여는 시각뿐이다.

## API

- `POST /api/v1/reminders` `{authCode, id, openAt}` → 204. `authCode`는 `User.createAnonymousKeyAuthCode()`의 코드. 서버가 파트너 API(mTLS)로 익명 사용자 키로 바꾼다.
  같은 사용자·같은 id는 시각만 바꾼다. `openAt`은 지금+30초 ~ 30년 뒤(unix 초). 사용자당 대기 중 300개까지(429).
- `DELETE /api/v1/reminders/{id}` `{authCode}` → 204. 그 사용자의 것만 지운다. 없어도 204.
- `GET /healthz` → `{ok, commit, db, mtls, template}`.

오류: 400 형식, 401 코드 무효·만료, 429 한도, 502 파트너 API 실패, 503 설정 없음(인증서·DATA_KEY·DB).

## 발송

프로세스 안의 루프가 20초마다 여는 시각이 지난 알림을 `send-message`(단건, 밤에도 발송)로 보내고 행을 지운다.
헤더 `x-anon-key`, 본문 `{templateSetCode, context: {id}}`. 한도·서버 오류는 최대 6번까지 다시 시도(1·2·4…분, 최대 1시간), 하루 넘게 늦은 알림은 버린다.
하루 집계는 `push_stat`(registered, sent, failed). 누가 받았는지는 남기지 않는다.

## 저장하는 것

`reminder(user_hash, anon_key_enc, ref, open_at, …)`. `user_hash` = HMAC(익명 키), `anon_key_enc` = AES-GCM(익명 키). 키는 `DATA_KEY`에서 갈라 쓴다.

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `DATABASE_URL` | 예 | Postgres. 기동할 때 `schema.sql`을 적용한다 |
| `DATA_KEY` | 예 | base64 32바이트. 바꾸면 등록된 알림을 보낼 수 없다 |
| `TOSS_MTLS_CERT`, `TOSS_MTLS_KEY` | 예 | 콘솔에서 받은 인증서·키(경로 또는 PEM 본문) |
| `PUSH_TEMPLATE_CODE` | 예 | 콘솔 기능성 메시지 발송 코드. 비우면 발송 루프를 돌리지 않는다 |
| `CORS_ORIGINS` | 아니오 | 기본 `https://tell-you-later.{apps,private-apps,web,private-web}.tossmini.com` |
| `ENV` | 아니오 | `dev`면 `http://localhost:5173` CORS 허용 |

## 개발

```sh
uv sync
TEST_DATABASE_URL=postgresql://... uv run pytest   # DB가 없으면 DB 테스트는 건너뛴다
uv run ruff check app tests
```
