# 토스 미니앱판

앱인토스(토스 미니앱) `tell-you-later`. 화면 코드는 웹판(`../src`)을 그대로 쓰고, 미니앱에서 달라지는 부분만 여기에 있다.
알림 서버는 [`../push-server`](../push-server/README.md).

## 웹판과 다른 점

| | 웹판 | 미니앱 |
|---|---|---|
| 보내기 | 링크 복사·공유 | `Share.createLink(intoss://tell-you-later/letter?l=v1.…)` → `Share.sendMessage` |
| 받는 사람의 "나중에 알려 주기" | 캘린더 저장 | 토스 알림 신청(열리는 날 기능성 푸시) |
| 다시 찾기 | 링크를 잃어버리면 끝 | 편지함(토스에서 연 편지와 보낸 편지를 **이 기기 저장소**에 둔다) |
| 본문 길이 | 2,000자 | 1,000자(공유 링크 길이 때문. 실기기에서 한도를 확인해 `src/TossApp.tsx` `BODY_MAX`를 정한다) |
| 언어 | 한국어·영어 | 한국어 |
| 광고 | 없음 | 링크 완성 화면·편지함 맨 아래 배너. 편지를 읽거나 기다리는 화면에는 넣지 않는다 |

웹판 코드는 `src/platform.ts`의 `PlatformContext`로 갈라진다(본문 길이, 언어 링크, 쓰기 화면 머리 버튼, 문구 덮어쓰기, 알림 버튼 동작).
미니앱 SDK는 웹판 번들에 들어가지 않는다.

## 알림이 "서버도 못 연다"를 깨지 않는 방식

- 서버에 가는 것: 토스 일회용 코드(서버가 익명 사용자 키로 바꾼다), 기기에서 만든 무작위 id, 여는 시각. **편지 내용·링크·이름은 보내지 않는다.**
- 편지 링크는 기기 편지함(`Storage`, 키 `letters-v1`)에 id와 함께 둔다.
- 여는 시각에 서버가 기능성 메시지를 보내고, 그 행을 지운다. 알림을 누르면 `intoss://tell-you-later/inbox?id=…`로 들어와 기기 편지함에서 id로 링크를 찾아 연다.
- 기기를 바꿨거나 토스를 다시 설치해 편지함이 비었으면 "이 기기에서 편지를 찾지 못했어요"를 보여 주고 링크를 다시 열라고 안내한다.

## 라우트(해시)

`''` 쓰기 · `/done` 링크 완성 · `/inbox` 편지함 · `/inbox?id=…` 알림으로 들어온 편지 · `v1.…` 받은 편지.
시스템 뒤로 가기는 쓰기 화면이 아니면 `graniteEvent backEvent`로 직접 처리한다(연봉체크와 같은 방식).

## 실행·빌드

루트에서 먼저 `npm install`(react·tlock-js 등은 루트 `node_modules` 하나만 쓴다. 이 폴더에 react를 설치하지 않는다).

```sh
cd toss
npm install
cp .env.example .env.local   # VITE_API_BASE_URL, VITE_PUSH_TEMPLATE_CODE, VITE_BANNER_AD_GROUP_ID
npm run dev
npm test
npm run build:qa             # 실기기 테스트 번들. .env.production을 쓰고 광고 ID만 공식 테스트 ID로 바꾼다
npm run build                # 검수·출시 번들
```

콘솔에 올려 토스 앱에서 테스트하는 번들은 반드시 `build:qa`로 만든다(실제 광고 ID로 테스트하면 광고 정책 위반).

## 콘솔에서 할 일

1. 미니앱 등록(appName `tell-you-later`), mTLS 인증서 발급 → 알림 서버 `TOSS_MTLS_CERT`/`TOSS_MTLS_KEY`.
2. 푸시알림 → 알림 동의문 만들기(트리거: 편지가 열리는 시각) → 기능성 메시지 만들기, 동의문 연결.
   - 알림은 여는 시각 5분 전에 간다(`toss/src/remind.tsx` LEAD_MS). 5분 안에 열리는 편지는 신청을 받지 않는다.
   - 지금 쓰는 메시지: 제목 `곧 열려요`, 본문 `기다리던 편지가 5분 뒤에 열려요.`, 발송 코드 `tell-you-later-letter-soon`
     (처음 만든 `tell-you-later-letter-open` 「편지 도착 / 기다리던 편지가 지금 열렸어요.」는 여는 시각에 보내던 때 것)
   - 누르면 열 화면: `intoss://tell-you-later/inbox?id={{id}}` (서버가 context에 `id`를 넣는다)
   - 발송 코드(`tell-you-later-…`) → 미니앱 `VITE_PUSH_TEMPLATE_CODE`, 서버 `PUSH_TEMPLATE_CODE`, 자동 올리기(`.github/workflows/toss-deploy.yml`)
3. 배너 광고 그룹 → `VITE_BANNER_AD_GROUP_ID`. 2026-12-26부터 자연유입 500명이 넘어야 광고가 나간다(기능성 알림으로 들어온 방문도 자연유입에 든다).
