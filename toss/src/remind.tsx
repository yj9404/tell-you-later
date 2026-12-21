import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Notification, type NotificationAgreementResult } from '@apps-in-toss/web-framework'
import { longDate } from '../../src/lib/date.ts'
import type { UseRemind } from '../../src/platform.ts'
import { addReminder, API_BASE, removeReminder } from './api.ts'
import { keepLetter, markRemind, type SavedLetter } from './letters.ts'
import s from './toss.module.css'

// 열리는 날 토스 알림. 서버에는 기기에서 만든 id와 여는 시각만 간다(편지 내용·링크는 가지 않는다).
// 순서: 알림 동의(콘솔 동의문이 연결된 템플릿) → 일회용 코드 발급 → 서버 등록 → 편지함에 표시.

const TEMPLATE_CODE = import.meta.env.VITE_PUSH_TEMPLATE_CODE ?? ''

/** 알림 서버·발송 코드가 모두 있어야 알림을 받는다. 없으면 잠김 화면 버튼은 '편지함에 저장'으로 동작한다. */
export const PUSH_READY = !!(API_BASE && TEMPLATE_CODE)
/** 여는 시각까지 이보다 적게 남았으면 신청받지 않는다(알림보다 화면에서 열리는 게 빠르다). */
const MIN_LEAD_MS = 60_000

export type RemindResult = 'ok' | 'already' | 'soon' | 'opened' | 'rejected' | 'update' | 'unavailable' | 'failed'

export function remindMessage(r: RemindResult, at: Date): string {
  switch (r) {
    case 'ok':
      return `${longDate(at)}에 토스로 알려 드릴게요`
    case 'already':
      return '이미 알림을 신청했어요. 편지함에서 끌 수 있어요'
    case 'soon':
      return '곧 열려요. 이 화면에서 조금만 기다려 주세요'
    case 'opened':
      return '이미 열린 편지예요'
    case 'rejected':
      return '알림에 동의하면 열리는 날 알려 드릴게요'
    case 'update':
      return '토스 앱을 업데이트하면 알림을 받을 수 있어요'
    case 'unavailable':
      return '알림 기능을 준비하고 있어요'
    case 'failed':
      return '알림을 신청하지 못했어요. 잠시 뒤 다시 시도해 주세요'
  }
}

function askAgreement(): Promise<NotificationAgreementResult> {
  return new Promise((resolve, reject) => {
    let cleanup: (() => void) | null = null
    let done = false
    const finish = (fn: () => void) => {
      if (done) return
      done = true
      // 콜백 안에서 바로 부르면 아직 cleanup이 대입되기 전일 수 있다.
      queueMicrotask(() => cleanup?.())
      fn()
    }
    cleanup = Notification.requestAgreement({
      options: { templateCode: TEMPLATE_CODE },
      onEvent: ({ type }) => finish(() => resolve(type)),
      onError: (err) => finish(() => reject(err)),
    })
    if (done) cleanup()
  })
}

/** 편지 하나에 알림을 신청한다. 버튼을 누른 뒤에만 부른다(진입할 때 동의 시트를 자동으로 띄우지 않는다). */
export async function requestReminder(letter: SavedLetter): Promise<RemindResult> {
  const left = letter.unlockAt - Date.now()
  if (left <= 0) return 'opened'
  if (letter.remind) return 'already'
  if (left < MIN_LEAD_MS) return 'soon'
  if (!API_BASE || !TEMPLATE_CODE) return 'unavailable'
  try {
    if (!Notification.requestAgreement.isSupported()) return 'update'
  } catch {
    return 'unavailable'
  }
  let agreement: NotificationAgreementResult
  try {
    agreement = await askAgreement()
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    if (code === 'UNSUPPORTED_APP_VERSION') return 'update'
    if (code === 'TERMS_DISAGREED_MEMBER') return 'rejected'
    console.warn('알림 동의 실패', err)
    return 'failed'
  }
  if (agreement === 'agreementRejected') return 'rejected'
  try {
    await addReminder(letter.id, new Date(letter.unlockAt))
  } catch (err) {
    console.warn('알림 등록 실패', err)
    return 'failed'
  }
  await markRemind(letter.id, true)
  return 'ok'
}

/** 알림을 끈다. 서버에서 지우지 못해도 기기 표시는 그대로 둔다(다음에 다시 시도할 수 있게). */
export async function cancelReminder(letter: SavedLetter): Promise<boolean> {
  try {
    await removeReminder(letter.id)
  } catch (err) {
    console.warn('알림 삭제 실패', err)
    return false
  }
  await markRemind(letter.id, false)
  return true
}

const TOAST_MS = 3200

export function useToast(): [ReactNode, (text: string) => void] {
  const [text, setText] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const show = useCallback((next: string) => {
    clearTimeout(timer.current)
    setText(next)
    timer.current = setTimeout(() => setText(''), TOAST_MS)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const node = text ? (
    <div className={s.toast} role="status">
      {text}
    </div>
  ) : null
  return [node, show]
}

/** 받는 사람 잠김 화면의 버튼(웹판의 '캘린더에 저장' 자리). */
export const useTossRemind: UseRemind = (src) => {
  const [toast, show] = useToast()
  const busy = useRef(false)
  const onSaveCalendar = () => {
    if (busy.current) return
    busy.current = true
    void (async () => {
      try {
        const saved = await keepLetter(src.fragment, 'received')
        if (!saved) return show('링크가 깨져서 편지함에 담지 못했어요')
        if (!PUSH_READY) return show(`편지함에 담았어요. ${longDate(src.unlockAt)}에 편지함에서 열어 보세요`)
        show(remindMessage(await requestReminder(saved), src.unlockAt))
      } finally {
        busy.current = false
      }
    })()
  }
  return { onSaveCalendar, overlay: toast }
}
