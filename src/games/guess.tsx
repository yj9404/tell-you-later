import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { buzz, useFlash, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import { isCode, makeSecret, score, type Score } from './baseball.ts'
import s from './guess.module.css'

const KEYS = ['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok'] as const
type Key = (typeof KEYS)[number]

type Turn = Score & { g: string }
/** 저장 모양. 예전 1~100 게임은 숫자 하나만 저장했으므로 그건 기록 없음으로 본다 */
type Saved = { best: number; round?: { secret: string; history: string[] } }

function readSaved(raw: unknown): Saved {
  if (!raw || typeof raw !== 'object') return { best: 0 }
  const o = raw as { best?: unknown; round?: { secret?: unknown; history?: unknown } }
  const best = typeof o.best === 'number' && o.best > 0 ? Math.floor(o.best) : 0
  const r = o.round
  if (r && isCode(r.secret) && Array.isArray(r.history) && r.history.every(isCode)) {
    return { best, round: { secret: r.secret, history: r.history as string[] } }
  }
  return { best }
}

/** 저장한 입력(오래된 것부터)을 화면용 결과(최근 것부터)로 */
const turns = (secret: string, history: string[]): Turn[] => history.map((g) => ({ g, ...score(secret, g) })).reverse()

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

/** 2S 1B 표시. 0은 빼고, 둘 다 0이면 아웃 */
function Result({ s: strike, b }: Score) {
  if (!strike && !b) return <em className={s.out}>아웃</em>
  return (
    <>
      {strike > 0 && <em className={s.strike}>{strike}S</em>}
      {b > 0 && <em className={s.ball}>{b}B</em>}
    </>
  )
}

/** 잠금화면: 0000~9999 비밀번호 숫자야구. 잠금화면 숫자판처럼 누른다 */
export function Guess({ uid }: GameProps) {
  const [raw, setRaw] = useStored<unknown>(k('lock', uid), null)
  const saved = readSaved(raw)
  const best = saved.best

  // 하던 판이 있으면 이어서 한다.
  const [secret, setSecret] = useState(() => saved.round?.secret ?? makeSecret())
  const [history, setHistory] = useState<Turn[]>(() => (saved.round ? turns(saved.round.secret, saved.round.history) : []))
  const [value, setValue] = useState('')
  const [done, setDone] = useState(false)
  const [record, setRecord] = useState(false)
  const [shake, setShake] = useState(0) // 틀릴 때마다 바뀌어 흔들기를 다시 튼다
  const [flash, showFlash] = useFlash(1300)
  const stripRef = useRef<HTMLDivElement>(null)

  // 새 결과가 왼쪽 맨 앞에 붙으니 그쪽으로 되돌린다.
  useLayoutEffect(() => {
    if (stripRef.current) stripRef.current.scrollLeft = 0
  }, [history.length])

  const submit = () => {
    if (done || value.length < 4) return
    // 이미 해 본 숫자는 횟수에 넣지 않는다.
    if (history.some((t) => t.g === value)) {
      setValue('')
      setShake(nextId())
      showFlash('이미 해 본 숫자예요')
      buzz(20)
      return
    }
    const turn: Turn = { g: value, ...score(secret, value) }
    const next = [turn, ...history]
    setHistory(next)
    setValue('')
    if (turn.s === 4) {
      const isRecord = !best || next.length < best
      setDone(true)
      setRecord(isRecord)
      setRaw({ best: isRecord ? next.length : best } satisfies Saved)
      buzz(40)
    } else {
      setRaw({ best, round: { secret, history: next.map((t) => t.g).reverse() } } satisfies Saved)
      setShake(nextId())
      buzz(turn.s || turn.b ? 14 : 22)
    }
  }

  const press = (key: Key) => {
    if (done) return
    if (key === 'ok') return submit()
    if (key === 'del') {
      setValue((v) => v.slice(0, -1))
      buzz(5)
      return
    }
    if (value.length >= 4) return
    setValue(value + key)
    buzz(5)
  }

  // 컴퓨터에서는 자판으로도 누를 수 있다.
  const pressRef = useRef(press)
  pressRef.current = press
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key as Key)
      else if (e.key === 'Backspace') pressRef.current('del')
      else if (e.key === 'Enter' && el?.tagName !== 'BUTTON') pressRef.current('ok')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const again = () => {
    setSecret(makeSecret())
    setHistory([])
    setValue('')
    setDone(false)
    setRecord(false)
    setRaw({ best } satisfies Saved)
    buzz(10)
  }

  const tries = history.length
  const slots = [0, 1, 2, 3].map((i) => value[i] ?? '')
  const side = done ? `${tries}번 만에` : tries ? `${tries}번째${best ? ` · 최고 ${best}번` : ''}` : best ? `최고 ${best}번` : undefined

  return (
    <Card title="숫자야구" side={side}>
      <div className={`${s.panel} ${done ? s.won : ''}`}>
        <div className={s.top}>
          <LockIcon open={done} />
          <div
            key={shake}
            className={`${s.slots} ${shake && !done ? s.shake : ''}`}
            aria-label={done ? `비밀번호 ${secret}` : value ? `입력한 숫자 ${value.split('').join(' ')}` : '입력한 숫자 없음'}
          >
            {done
              ? secret.split('').map((c, i) => (
                  <span key={i} className={`${s.slot} ${s.slotWin}`} style={{ animationDelay: `${i * 0.07}s` }}>
                    {c}
                  </span>
                ))
              : slots.map((c, i) => (
                  <span key={i} className={`${s.slot} ${c ? s.filled : ''} ${i === value.length ? s.cur : ''}`}>
                    {c ? <b key={c + i}>{c}</b> : <i />}
                  </span>
                ))}
          </div>
          <span className={s.balance} aria-hidden="true" />
        </div>

        <div className={s.bottom} role="status">
          {done ? (
            <div className={s.winLine}>
              <span>{tries}번 만에 풀었어요</span>
              {record ? <em className={s.recordBadge}>최고 기록이에요!</em> : <em className={s.bestBadge}>최고 {best}번</em>}
            </div>
          ) : tries ? (
            <div ref={stripRef} className={s.strip}>
              {history.map((t, i) => (
                <span key={tries - i} className={`${s.chip} ${i === 0 ? s.latest : ''}`}>
                  <b>{t.g}</b>
                  <Result s={t.s} b={t.b} />
                </span>
              ))}
            </div>
          ) : (
            <span className={s.idle}>0000~9999, 숫자가 겹칠 수도 있어요</span>
          )}
          {flash && !done && (
            <span key={flash + shake} className={s.flash}>
              {flash}
            </span>
          )}
        </div>

        {done && (
          <div className={s.sparkles} aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ ['--a' as string]: `${i * 30}deg`, animationDelay: `${0.25 + (i % 3) * 0.05}s` }} />
            ))}
          </div>
        )}
      </div>

      {done ? (
        <div className={s.after}>
          <span className={s.afterText}>비밀번호는 풀었지만 편지는 그날 열려요</span>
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
              disabled={key === 'ok' && value.length < 4}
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
