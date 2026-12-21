import { User } from '@apps-in-toss/web-framework'

// 알림 서버(../push-server). 편지 내용·링크는 보내지 않는다.
// 보내는 것: 토스가 발급한 일회용 코드(서버가 익명 사용자 키로 바꾼다), 여는 시각, 기기에서 만든 무작위 id.

export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function authCode(): Promise<string> {
  const { code } = await User.createAnonymousKeyAuthCode()
  if (!code) throw new ApiError(0, 'no auth code')
  return code
}

async function call(method: 'POST' | 'DELETE', path: string, body: object): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, authCode: await authCode() }),
  })
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => ''))
}

/** 여는 시각에 토스 알림을 보내 달라고 등록한다. 같은 id로 다시 부르면 시각만 바꾼다. */
export const addReminder = (id: string, openAt: Date) => call('POST', '/api/v1/reminders', { id, openAt: Math.floor(openAt.getTime() / 1000) })

/** 등록한 알림을 지운다. 없으면 그냥 성공한다. */
export const removeReminder = (id: string) => call('DELETE', `/api/v1/reminders/${id}`, {})
