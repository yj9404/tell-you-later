import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import s from './rhythm.module.css'

// 플레이어: 왔다 갔다 하는 점이 초록 칸에 닿을 때 탭. 콤보가 쌓일수록 빨라진다.

/** 1초에 가는 거리(왼쪽 끝→오른쪽 끝이 1). 콤보마다 조금씩 빨라지고 MAX에서 멈춘다 */
const BASE = 0.7
const MAX = 1.6
const speedOf = (combo: number) => Math.min(MAX, BASE + combo * 0.045)
/** 빨라질수록 판정 칸을 조금 넓혀 준다(가운데에서 떨어진 거리, 0~0.5) */
function windowsOf(speed: number) {
  const t = (speed - BASE) / (MAX - BASE)
  return { perfect: 0.03 + 0.02 * t, good: 0.085 + 0.04 * t }
}

type Kind = 'perfect' | 'good' | 'miss'
interface Pop {
  id: number
  kind: Kind
  text: string
}
interface Burst {
  id: number
  kind: Kind
  big: boolean
}

const LABEL: Record<Kind, string> = { perfect: 'PERFECT', good: 'GOOD', miss: 'MISS' }
// 불꽃 방향(도)과 거리(px)
const SPARKS = Array.from({ length: 12 }, (_, i) => ({ a: i * 30 + (i % 2) * 11, d: 20 + (i % 3) * 9 }))
// 배경 이퀄라이저 막대
const EQ = Array.from({ length: 22 }, (_, i) => ({ delay: -((i * 0.37) % 1.1), dur: 0.7 + ((i * 7) % 5) * 0.09 }))

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function Rhythm({ uid }: GameProps) {
  const [best, setBest] = useStored(k('player', uid), 0)
  const [combo, setCombo] = useState(0)
  const [pops, setPops] = useState<Pop[]>([])
  const [bursts, setBursts] = useState<Burst[]>([])
  const [played, setPlayed] = useState(false)

  const lane = useRef<HTMLSpanElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const zone = useRef<HTMLSpanElement>(null)
  const stage = useRef<HTMLButtonElement>(null)
  const phase = useRef(0) // 0~2. 1 미만이면 오른쪽으로, 이상이면 왼쪽으로 간다
  const speed = useRef(BASE)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const sp = speedOf(combo)
  const win = windowsOf(sp)
  useEffect(() => {
    speed.current = sp
  }, [sp])

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }

  // 점 움직이기. 리렌더 없이 transform만 바꿔 60fps를 지킨다.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let width = lane.current?.clientWidth ?? 0
    const ro = new ResizeObserver(() => (width = lane.current?.clientWidth ?? 0))
    if (lane.current) ro.observe(lane.current)
    const calm = reduced()
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      const before = phase.current
      phase.current = (before + dt * speed.current) % 2
      const p = phase.current
      const x = p < 1 ? p : 2 - p
      if (dot.current) dot.current.style.transform = `translateX(${x * width}px) scaleX(${p < 1 ? 1 : -1})`
      // 가운데(박자)를 지나는 순간 판정 칸이 한 번 뛴다
      const crossed = (before < 0.5 && p >= 0.5) || (before < 1.5 && p >= 1.5)
      if (crossed && zone.current && !calm) {
        zone.current.animate([{ transform: 'translate(-50%,-50%) scale(1.25)', filter: 'brightness(1.6)' }, { transform: 'translate(-50%,-50%) scale(1)', filter: 'brightness(1)' }], {
          duration: 280,
          easing: 'cubic-bezier(.2,.8,.3,1)',
        })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const pending = timers.current
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      for (const t of pending) clearTimeout(t)
      pending.clear()
    }
  }, [])

  const judge = (kind: Kind, text: string, big = false) => {
    const id = nextId()
    setPops((cur) => [...cur.slice(-2), { id, kind, text }])
    later(() => setPops((cur) => cur.filter((x) => x.id !== id)), 700)
    if (kind !== 'miss' && !reduced()) {
      setBursts((cur) => [...cur.slice(-3), { id, kind, big }])
      later(() => setBursts((cur) => cur.filter((x) => x.id !== id)), 650)
    }
  }

  const tap = () => {
    setPlayed(true)
    const p = phase.current
    const off = Math.abs((p < 1 ? p : 2 - p) - 0.5)
    if (off < win.good) {
      const kind: Kind = off < win.perfect ? 'perfect' : 'good'
      const c = combo + 1
      setCombo(c)
      if (c > best) setBest(c)
      const milestone = c % 10 === 0
      judge(kind, milestone ? `${c} COMBO!` : LABEL[kind], milestone || kind === 'perfect')
      buzz(milestone ? 30 : kind === 'perfect' ? 14 : 7)
    } else {
      setCombo(0)
      judge('miss', LABEL.miss)
      buzz(40)
      if (!reduced()) {
        stage.current?.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
          { duration: 260, easing: 'ease-out' },
        )
      }
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) tap()
    }
  }

  const level = sp / BASE
  const hot = combo >= 10

  return (
    <Card title="박자 맞추기" side={best ? `최고 ${best}콤보` : undefined}>
      <button ref={stage} type="button" className={`${s.stage} ${hot ? s.hot : ''}`} aria-label={`박자 맞추기. 점이 초록 칸에 닿을 때 누르세요. 지금 ${combo}콤보`} onPointerDown={tap} onKeyDown={onKey}>
        <span className={s.eq} aria-hidden="true">
          {EQ.map((b, i) => (
            <span key={i} style={{ animationDelay: `${b.delay}s`, animationDuration: `${(b.dur / level).toFixed(2)}s` }} />
          ))}
        </span>

        <span className={s.top} aria-hidden="true">
          <span className={s.combo}>
            <span key={combo} className={`${s.comboNum} ${combo ? s.bump : ''}`}>
              {combo}
            </span>
            <span className={s.comboLabel}>COMBO</span>
          </span>
          <span className={s.speed}>
            <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 1l7 4-7 4z" fill="currentColor" />
            </svg>
            x{level.toFixed(1)}
          </span>
        </span>

        <span ref={lane} className={s.lane} aria-hidden="true">
          <span className={s.track} />
          <span ref={zone} className={s.zone} style={{ width: `${win.good * 200}%` }}>
            <span className={s.core} style={{ width: `${(win.perfect / win.good) * 100}%` }} />
          </span>
          <span ref={dot} className={s.dotWrap}>
            <span className={s.tail} />
            <span className={s.dot} />
          </span>
          {bursts.map((b) => (
            <span key={b.id} className={`${s.burst} ${b.kind === 'perfect' ? s.gold : ''}`}>
              {b.big && <span className={s.ring} />}
              {SPARKS.map((p, i) => (
                <span key={i} className={s.spark} style={{ '--a': `${p.a}deg`, '--d': `${p.d * (b.big ? 1.35 : 1)}px` } as CSSProperties} />
              ))}
            </span>
          ))}
          {pops.map((p) => (
            <span key={p.id} className={`${s.pop} ${s[p.kind]}`}>
              {p.text}
            </span>
          ))}
        </span>

        <span className={`${s.hint} ${played ? s.gone : ''}`} aria-hidden="true">
          점이 초록 칸에 닿을 때 탭하세요
        </span>
      </button>
    </Card>
  )
}
