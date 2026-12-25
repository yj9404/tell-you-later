import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Device, File, Notification, Share, type NotificationAgreementResult } from '@apps-in-toss/web-framework'
import { androidIntentUrl, eventTitle, googleCalendarUrl, type CalendarEvent } from '../../src/lib/calendar.ts'
import { longDate } from '../../src/lib/date.ts'
import { buildIcs } from '../../src/lib/ics.ts'
import type { UseRemind } from '../../src/platform.ts'
import { addReminder, API_BASE, removeReminder } from './api.ts'
import { keepLetter, markRemind, type SavedLetter } from './letters.ts'
import { letterDeepLink } from './router.ts'
import s from './toss.module.css'

// 열리는 날 토스 알림. 서버에는 기기에서 만든 id와 여는 시각만 간다(편지 내용·링크는 가지 않는다).
// 순서: 알림 동의(콘솔 동의문이 연결된 템플릿) → 일회용 코드 발급 → 서버 등록 → 편지함에 표시.

const TEMPLATE_CODE = import.meta.env.VITE_PUSH_TEMPLATE_CODE ?? ''

/** 알림 서버·발송 코드가 모두 있어야 알림을 받는다. 없으면 잠김 화면 버튼은 '편지함에 저장'으로 동작한다. */
export const PUSH_READY = !!(API_BASE && TEMPLATE_CODE)
/** 알림은 여는 시각보다 이만큼 먼저 보낸다. 이보다 적게 남았으면 신청받지 않고 버튼도 숨긴다. */
export const LEAD_MS = 5 * 60_000

/** 지금 이 편지에 토스 알림을 신청할 수 있는지(서버·발송 코드가 있고 여는 시각까지 5분 넘게 남았는지). */
export const canRemind = (unlockAt: number | Date, now = Date.now()) => PUSH_READY && enoughLead(unlockAt, now)

/** 여는 시각까지 5분 이상 남았는지 */
export const enoughLead = (unlockAt: number | Date, now = Date.now()) => +unlockAt - now >= LEAD_MS

export type RemindResult = 'ok' | 'already' | 'soon' | 'opened' | 'rejected' | 'update' | 'unavailable' | 'failed'

export function remindMessage(r: RemindResult, at: Date): string {
  switch (r) {
    case 'ok':
      return `${longDate(at)}, 열리기 5분 전에 토스로 알려 드릴게요`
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
  if (left < LEAD_MS) return 'soon'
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
    await addReminder(letter.id, new Date(letter.unlockAt - LEAD_MS))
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

/** "2027년 1월 1일 금요일 15시" → ["2027년 1월 1일 금요일", "15시에 열려요"]. 날짜와 시각 사이에서만 줄을 바꾼다. */
export function sheetTitleLines(date: string): string[] {
  const m = /^(.*요일) (.+)$/.exec(date)
  return m ? [m[1], `${m[2]}에 열려요`] : [`${date}에 열려요`]
}

/** 캘린더 일정 설명에 넣을 링크. 토스 공유 링크를 만들고, 못 만들면 안내 문장만 넣는다. */
async function eventLink(fragment: string): Promise<string> {
  try {
    return await Share.createLink({ path: letterDeepLink(fragment) })
  } catch {
    return '토스 미니앱 “그날 열리는 편지”의 편지함에서 열 수 있어요.'
  }
}

type CalendarResult = 'opened' | 'saved' | 'failed'

/** 기기 캘린더에 넣는다. Android는 캘린더 앱의 일정 추가 화면, iOS는 .ics 파일을 저장해 캘린더로 연다. */
async function addToDeviceCalendar(event: CalendarEvent, uid: string): Promise<CalendarResult> {
  try {
    if (Device.os === 'android') {
      await Device.openURL(androidIntentUrl(event))
      return 'opened'
    }
    if (File.saveBase64.isSupported()) {
      const ics = buildIcs({ title: event.title, note: '그날 이 링크에서 열어 볼 수 있어요.', unlockAt: event.start, link: event.link, uid })
      const data = btoa(String.fromCharCode(...new TextEncoder().encode(ics)))
      await File.saveBase64({ data, fileName: 'letter.ics', mimeType: 'text/calendar' })
      return 'saved'
    }
  } catch (err) {
    console.warn('캘린더 저장 실패', err)
  }
  return addToGoogleCalendar(event)
}

async function addToGoogleCalendar(event: CalendarEvent): Promise<CalendarResult> {
  try {
    await Device.openURL(googleCalendarUrl(event))
    return 'opened'
  } catch (err) {
    console.warn('구글 캘린더 열기 실패', err)
    return 'failed'
  }
}

/**
 * 받는 사람 잠김 화면의 버튼(웹판의 '캘린더에 저장' 자리).
 * 누르면 아래에서 고르는 창이 열린다: 토스 알림(준비됐을 때) / 캘린더 앱에 추가 / 구글 캘린더에 추가.
 * 토스에서 연 편지는 이미 편지함에 들어 있다(TossApp ReceivedLetter).
 */
export const useTossRemind: UseRemind = (src) => {
  const [toast, show] = useToast()
  const [open, setOpen] = useState(false)
  const busy = useRef(false)

  const run = (fn: () => Promise<string | null>) => {
    if (busy.current) return
    busy.current = true
    setOpen(false)
    void fn()
      .then((msg) => msg && show(msg))
      .finally(() => (busy.current = false))
  }

  const event = async (): Promise<CalendarEvent> => ({
    title: eventTitle(src.from),
    start: src.unlockAt,
    link: await eventLink(src.fragment),
  })

  const remind = () =>
    run(async () => {
      const saved = await keepLetter(src.fragment, 'received')
      if (!saved) return '링크가 깨져서 알림을 신청할 수 없어요'
      return remindMessage(await requestReminder(saved), src.unlockAt)
    })
  const device = () =>
    run(async () => {
      const r = await addToDeviceCalendar(await event(), src.uid)
      return r === 'saved' ? '캘린더 파일을 저장했어요. 파일을 열면 캘린더에 들어가요' : r === 'failed' ? '캘린더를 열지 못했어요' : null
    })
  const google = () =>
    run(async () => ((await addToGoogleCalendar(await event())) === 'failed' ? '구글 캘린더를 열지 못했어요' : null))

  const overlay = (
    <>
      {open && (
        <div className={s.sheetBackdrop} onClick={() => setOpen(false)}>
          <div className={s.sheet} role="dialog" aria-label="열리는 날 잊지 않기" onClick={(e) => e.stopPropagation()}>
            <p className={s.sheetTitle}>
              {sheetTitleLines(longDate(src.unlockAt)).map((line) => (
                <span key={line} className={s.sheetTitleLine}>
                  {line}
                </span>
              ))}
            </p>
            {PUSH_READY && (
              <button type="button" className={s.sheetPrimary} onClick={remind}>
                토스 알림 받기
              </button>
            )}
            <button type="button" className={s.sheetItem} onClick={device}>
              캘린더 앱에 추가
            </button>
            <button type="button" className={s.sheetItem} onClick={google}>
              구글 캘린더에 추가
            </button>
            <button type="button" className={s.sheetClose} onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
        </div>
      )}
      {toast}
    </>
  )
  // 5분 안에 열리면 알림도 캘린더도 의미가 없으니 버튼을 숨긴다(화면에서 기다리면 열린다).
  return { onSaveCalendar: !enoughLead(src.unlockAt) ? undefined : () => setOpen(true), overlay }
}
