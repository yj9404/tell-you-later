import { useEffect, useRef, useState } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import s from './guess.module.css'

const secret = () => 1 + Math.floor(Math.random() * 100)
const KEYS = ['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok'] as const

type Hint = { kind: 'idle' | 'up' | 'down' | 'range' | 'win'; text: string }

/** 자물쇠. open이면 고리가 올라가며 열린다 */
function LockIcon({ open }: { open: boolean }) {
  return (
    <svg className={`${s.lock} ${open ? s.lockOpen : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <path className={s.shackle} d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="5" y="11" width="14" height="10" rx="2.5" fill="#FFFFFF" />
      <circle cx="12" cy="16" r="1.6" fill="#3B4FD8" />
    </svg>
  )
}

function Arrow({ up }: { up: boolean }) {
  return (
    <svg className={s.arrow} viewBox="0 0 12 12" aria-hidden="true" style={{ transform: up ? undefined : 'rotate(180deg)' }}>
      <path d="M6 1.5L10.5 7H7.5v3.5h-3V7H1.5z" fill="currentColor" />
    </svg>
  )
}

/** 잠금화면: 1~100 사이 비밀번호 맞히기(업다운). 잠금화면 숫자판처럼 누른다 */
export function Guess({ uid }: GameProps) {
  const [best, setBest] = useStored(k('lock', uid), 0)
  const [answer, setAnswer] = useState(secret)
  const [value, setValue] = useState('')
  const [tries, setTries] = useState(0)
  const [range, setRange] = useState<[number, number]>([1, 100])
  const [hint, setHint] = useState<Hint>({ kind: 'idle', text: '1부터 100 사이 숫자예요' })
  const [done, setDone] = useState(false)
  const [record, setRecord] = useState(false)
  const [shake, setShake] = useState(0) // 틀릴 때마다 바뀌어 흔들기를 다시 튼다
  const [marker, setMarker] = useState<number | null>(null)

  const submit = () => {
    const n = Number(value)
    if (!value || done) return
    const [lo, hi] = range
    // 이미 아니라고 알려 준 범위면 횟수에 넣지 않고 다시 알려 준다.
    if (n < lo || n > hi) {
      setValue('')
      setHint({ kind: 'range', text: `${lo}부터 ${hi} 사이에 있어요` })
      setShake(nextId())
      buzz(20)
      return
    }
    const t = tries + 1
    setTries(t)
    setValue('')
    setMarker(n)
    if (n === answer) {
      setDone(true)
      setRange([n, n])
      const isRecord = !best || t < best
      setHint({ kind: 'win', text: `${t}번 만에 풀었어요${isRecord ? ' · 새 기록이에요' : ''}` })
      setRecord(isRecord)
      if (isRecord) setBest(t)
      buzz(40)
    } else {
      const up = n < answer
      setRange(up ? [n + 1, hi] : [lo, n - 1])
      setHint({ kind: up ? 'up' : 'down', text: up ? `${n}보다 커요` : `${n}보다 작아요` })
      setShake(nextId())
      buzz(18)
    }
  }

  const press = (key: (typeof KEYS)[number]) => {
    if (done) return
    if (key === 'ok') return submit()
    if (key === 'del') {
      setValue((v) => v.slice(0, -1))
      buzz(5)
      return
    }
    const next = value + key
    // 0으로 시작하거나 100을 넘으면 받지 않는다.
    if (next === '0' || Number(next) > 100) {
      setShake(nextId())
      buzz(12)
      return
    }
    setValue(next)
    buzz(5)
  }

  // 컴퓨터에서는 자판으로도 누를 수 있다.
  const pressRef = useRef(press)
  pressRef.current = press
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key as (typeof KEYS)[number])
      else if (e.key === 'Backspace') pressRef.current('del')
      else if (e.key === 'Enter' && el?.tagName !== 'BUTTON') pressRef.current('ok')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const again = () => {
    setAnswer(secret())
    setTries(0)
    setValue('')
    setRange([1, 100])
    setMarker(null)
    setDone(false)
    setRecord(false)
    setHint({ kind: 'idle', text: '새 비밀번호를 걸었어요' })
    buzz(10)
  }

  const [lo, hi] = range
  const slots = [0, 1, 2].map((i) => value[i] ?? '')

  return (
    <Card title="비밀번호 맞히기" side={best ? `최고 ${best}번 만에` : tries ? `${tries}번째` : undefined}>
      <div className={`${s.panel} ${done ? s.won : ''}`}>
        <div className={s.top}>
          <LockIcon open={done} />
          <div key={shake} className={`${s.slots} ${shake && !done ? s.shake : ''}`} aria-label={value ? `입력한 숫자 ${value}` : '입력한 숫자 없음'}>
            {done
              ? String(answer)
                  .padEnd(3, ' ')
                  .split('')
                  .map((c, i) => (
                    <span key={i} className={`${s.slot} ${s.slotWin}`} style={{ animationDelay: `${i * 0.07}s` }}>
                      {c.trim()}
                    </span>
                  ))
              : slots.map((c, i) => (
                  <span key={i} className={`${s.slot} ${c ? s.filled : ''}`}>
                    {c ? <b key={c + i}>{c}</b> : <i />}
                  </span>
                ))}
          </div>
          <span className={s.rangeText}>
            {lo === hi ? lo : `${lo}~${hi}`}
          </span>
        </div>

        {/* 남은 범위 막대. 힌트를 받을수록 좁아진다 */}
        <div className={s.track} aria-hidden="true">
          <div className={s.span} style={{ left: `${lo - 1}%`, width: `${hi - lo + 1}%` }} />
          {marker !== null && <div className={s.marker} style={{ left: `${marker - 0.5}%` }} />}
        </div>

        <div key={hint.text + tries} className={`${s.hint} ${s[hint.kind]}`} role="status">
          {(hint.kind === 'up' || hint.kind === 'down') && <Arrow up={hint.kind === 'up'} />}
          {hint.text}
        </div>

        {done && (
          <div className={s.sparkles} aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} style={{ ['--a' as string]: `${i * 36}deg`, animationDelay: `${0.25 + (i % 3) * 0.05}s` }} />
            ))}
          </div>
        )}
      </div>

      {done ? (
        <div className={s.after}>
          <span className={s.afterText}>{record ? '비밀번호는 풀었지만 편지는 그날 열려요' : `최고 기록은 ${best}번이에요. 편지는 그날 열려요`}</span>
          <button type="button" className={s.again} onClick={again}>
            다시 하기
          </button>
        </div>
      ) : (
        <div className={s.pad}>
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`${s.key} ${key === 'ok' ? s.ok : key === 'del' ? s.del : ''}`}
              onClick={() => press(key)}
              disabled={key === 'ok' && !value}
              aria-label={key === 'ok' ? '확인' : key === 'del' ? '지우기' : key}
            >
              {key === 'ok' ? (
                '확인'
              ) : key === 'del' ? (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d="M11.5 9.5l5 5M16.5 9.5l-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              ) : (
                key
              )}
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}
