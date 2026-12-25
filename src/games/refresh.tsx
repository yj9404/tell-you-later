import { useEffect, useRef, useState } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, fmt, k, nextId, type GameProps } from './card.tsx'
import s from './refresh.module.css'

const QUEUE_START = 99_999
const COMBO_GAP = 650 // 이 안에 다시 누르면 연타가 이어진다(ms)
const BUSY_MS = 900 // 서버가 붐빈 뒤 잠깐 못 누르는 시간

type Kind = 'good' | 'bad' | 'lucky' | 'info'
interface Chip {
  id: number
  text: string
  kind: Kind
}

/** 한 자리 숫자 릴. 0~9를 세로로 세워 두고 밀어 올린다 */
function Digit({ d, place }: { d: number; place: number }) {
  return (
    <span className={s.digit}>
      <span className={s.reel} style={{ transform: `translateY(${-d * 10}%)`, transitionDelay: `${place * 25}ms` }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  )
}

/** 자리마다 굴러가는 숫자. 오른쪽부터 자리를 매겨 자릿수가 바뀌어도 같은 칸이 같은 자리를 맡는다 */
function Odometer({ value }: { value: number }) {
  const chars = fmt(value).split('')
  return (
    <span className={s.odo} aria-hidden="true">
      {chars.map((c, i) => {
        const place = chars.length - i
        return /\d/.test(c) ? <Digit key={`d${place}`} d={Number(c)} place={place} /> : <span key={`c${place}`} className={s.comma}>{c}</span>
      })}
    </span>
  )
}

/** 대기열: 새로고침 연타로 내 순번 당기기. 가끔 서버가 붐벼 밀려나고, 가끔 자리가 난다 */
export function Refresh({ uid }: GameProps) {
  const [pos, setPos] = useStored(k('queue', uid), QUEUE_START)
  const [rot, setRot] = useState(0)
  const [chips, setChips] = useState<Chip[]>([])
  const [combo, setCombo] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; kind: Kind } | null>(null)
  const [party, setParty] = useState(0) // 맨 앞에 닿을 때마다 바뀐다
  const comboRef = useRef(0)
  const last = useRef(0)
  const numRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const busyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const comboTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () => () => {
      clearTimeout(busyTimer.current)
      clearTimeout(comboTimer.current)
    },
    [],
  )
  const msgTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(msgTimer.current), [])
  const say = (text: string, kind: Kind) => {
    clearTimeout(msgTimer.current)
    setMsg({ text, kind })
    msgTimer.current = setTimeout(() => setMsg(null), 1600)
  }
  // 숫자를 흔들거나 번쩍이게 한다. 다시 그리지 않아야 숫자 릴이 그대로 굴러간다
  const jolt = (kind: 'bad' | 'lucky') => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const el = numRef.current
    if (!el) return
    const color = kind === 'bad' ? '#F03E3E' : '#F08C00'
    const base = getComputedStyle(el).color
    const move =
      kind === 'bad'
        ? ['translateX(0)', 'translateX(-7px)', 'translateX(6px)', 'translateX(-4px)', 'translateX(2px)', 'translateX(0)']
        : ['scale(1)', 'scale(1.1)', 'scale(0.98)', 'scale(1)']
    el.animate?.(
      still ? [{ color }, { color: base }] : move.map((transform, i) => ({ transform, color: i < move.length - 1 ? color : base })),
      { duration: kind === 'bad' ? 520 : 600, easing: 'ease-out' },
    )
    if (kind === 'bad') fillRef.current?.animate?.([{ background: '#F03E3E' }, { background: '#F03E3E', offset: 0.5 }, { background: '#2F54EB' }], { duration: 900 })
  }
  const chip = (text: string, kind: Kind) => setChips((all) => [...all.slice(-4), { id: nextId(), text, kind }])

  const tap = () => {
    if (busy) return
    setRot((r) => r + 360)
    if (pos <= 1) {
      buzz(8)
      return say('1번이에요. 그래도 시간이 돼야 들어가요', 'info')
    }

    const now = performance.now()
    const c = now - last.current < COMBO_GAP ? comboRef.current + 1 : 1
    last.current = now
    comboRef.current = c
    setCombo(c)
    clearTimeout(comboTimer.current)
    comboTimer.current = setTimeout(() => {
      comboRef.current = 0
      setCombo(0)
    }, COMBO_GAP + 300)

    const roll = Math.random()
    if (roll < 0.06) {
      // 서버가 붐벼서 뒤로 밀린다. 잠깐 버튼도 못 누른다.
      const back = 300 + Math.floor(Math.random() * 400)
      setPos(pos + back)
      chip(`+${fmt(back)}`, 'bad')
      say(`서버가 붐벼서 ${fmt(back)}명 밀렸어요`, 'bad')
      jolt('bad')
      comboRef.current = 0
      setCombo(0)
      setBusy(true)
      clearTimeout(busyTimer.current)
      busyTimer.current = setTimeout(() => setBusy(false), BUSY_MS)
      buzz(45)
      return
    }

    const lucky = roll < 0.1
    const step = lucky
      ? 1500 + Math.floor(Math.random() * 2500)
      : Math.round((30 + Math.random() * 400) * (1 + Math.min(c, 20) * 0.08))
    const next = Math.max(1, pos - step)
    setPos(next)
    chip(`-${fmt(pos - next)}`, lucky ? 'lucky' : 'good')
    if (next === 1) {
      setParty(nextId())
      jolt('lucky')
      say('맨 앞이에요!', 'lucky')
      buzz(60)
    } else if (lucky) {
      jolt('lucky')
      say(`자리가 났어요! ${fmt(pos - next)}명 건너뛰었어요`, 'lucky')
      buzz(25)
    } else {
      buzz(c >= 5 ? 10 : 8)
    }
  }

  const requeue = () => {
    setPos(QUEUE_START)
    setChips([])
    comboRef.current = 0
    setCombo(0)
    say('다시 줄을 섰어요', 'info')
    buzz(10)
  }

  const progress = Math.min(1, Math.max(0, (QUEUE_START - pos) / (QUEUE_START - 1)))
  const front = pos <= 1
  const status = msg ?? (combo >= 3 ? { text: `연타 ${combo}번째, 더 많이 당겨져요`, kind: 'good' as Kind } : null)

  return (
    <Card title="새로고침해서 순번 당기기" side="내 순번">
      <div className={s.top}>
        <div ref={numRef} className={`${s.num} ${front ? s.front : ''}`} role="status" aria-label={`내 순번 ${fmt(pos)}번`}>
          <Odometer value={pos} />
          <span className={s.unit}>번</span>
        </div>
        <div className={s.chips} aria-hidden="true">
          {chips.map((c) => (
            <span key={c.id} className={`${s.chip} ${s[c.kind]}`} onAnimationEnd={() => setChips((all) => all.filter((x) => x.id !== c.id))}>
              {c.text}
            </span>
          ))}
        </div>
        {party > 0 && (
          <div key={party} className={s.party} aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <i key={i} style={{ ['--a' as string]: `${i * 22.5}deg`, ['--d' as string]: `${40 + (i % 4) * 14}px` }} />
            ))}
          </div>
        )}
      </div>

      <div className={s.bar} role="img" aria-label={`진행률 ${Math.floor(progress * 100)}%`}>
        <div ref={fillRef} className={s.fill} style={{ width: `${Math.max(2, progress * 100)}%` }} />
      </div>

      <div className={s.status}>
        <span key={status?.text ?? 'wait'} className={`${s.statusText} ${status ? s[status.kind] : ''}`}>
          {status ? (
            status.text
          ) : (
            <>
              <span className={s.spin} aria-hidden="true" />
              {front ? '입장 순서를 기다리는 중' : '대기 중'}
            </>
          )}
        </span>
        <span className={s.percent}>{Math.floor(progress * 100)}%</span>
      </div>

      <div className={s.row}>
        <button type="button" className={s.refresh} onClick={tap} disabled={busy} aria-label={busy ? '다시 연결하는 중' : '새로고침'}>
          {busy ? (
            <span className={s.btnSpin} aria-hidden="true" />
          ) : (
            <svg className={s.icon} style={{ transform: `rotate(${rot}deg)` }} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.3 5.7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M20 4v7h-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {busy ? '다시 연결 중' : '새로고침'}
        </button>
        {front && (
          <button type="button" className={s.outline} onClick={requeue}>
            다시 줄 서기
          </button>
        )}
      </div>
    </Card>
  )
}
