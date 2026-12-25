import { generateHapticFeedback, type HapticFeedbackType } from '@apps-in-toss/web-framework'
import { useEffect, useRef, useState } from 'react'
import { EMPTY, knock, milestone, type KnockState } from './knock.ts'
import s from './toss.module.css'

// 기다리는 동안 하는 미니게임: 잠긴 편지의 자물쇠를 두드린다.
// 모든 테마 잠김 화면의 버튼 바로 위에 같은 모양으로 들어간다. 횟수는 편지마다 이 기기에만 저장한다.

const key = (uid: string) => `tyl.knock.${uid}`

function load(uid: string): KnockState {
  try {
    const v = JSON.parse(localStorage.getItem(key(uid)) ?? 'null') as Partial<KnockState> | null
    return v ? { ...EMPTY, total: v.total ?? 0, best: v.best ?? 0 } : EMPTY
  } catch {
    return EMPTY
  }
}

function save(uid: string, st: KnockState) {
  try {
    localStorage.setItem(key(uid), JSON.stringify({ total: st.total, best: st.best }))
  } catch {
    // 저장이 안 돼도 게임은 그대로 한다.
  }
}

function haptic(type: HapticFeedbackType) {
  try {
    void generateHapticFeedback({ type }).catch(() => {})
  } catch {
    // 진동을 못 쓰는 기기
  }
}

const NOTE_MS = 1800

export function Knock({ uid }: { uid: string }) {
  const [st, setSt] = useState(() => load(uid))
  const [shake, setShake] = useState(0)
  const [note, setNote] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (text: string) => {
    clearTimeout(timer.current)
    setNote(text)
    timer.current = setTimeout(() => setNote(''), NOTE_MS)
  }

  const onTap = () => {
    const next = knock(st, Date.now())
    setSt(next)
    save(uid, next)
    setShake((n) => n + 1)
    const line = milestone(next.total)
    if (line) {
      haptic('success')
      show(line)
    } else if (next.combo >= 5 && next.combo % 5 === 0) {
      haptic('tickMedium')
      show(next.combo > st.best ? `연타 ${next.combo}! 최고 기록` : `연타 ${next.combo}!`)
    } else {
      haptic('tickWeak')
    }
  }

  return (
    <div className={s.knock}>
      <button type="button" className={s.knockButton} onClick={onTap} aria-label={`자물쇠 두드리기, ${st.total}번 두드림`}>
        <svg key={shake} className={shake ? s.knockShake : undefined} aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <span>{st.total ? `${st.total.toLocaleString('ko-KR')}번 두드렸어요` : '기다리는 동안 자물쇠 두드리기'}</span>
      </button>
      {note && (
        <span className={s.knockNote} role="status">
          {note}
        </span>
      )}
    </div>
  )
}
