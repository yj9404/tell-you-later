import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import g from './games.module.css'
import s from './stamp.module.css'

// 결재 공문: 날인 칸이 좌우로 오가고, 가운데 왔을 때 도장을 찍는다.
// 80% 이상이면 승인, 담당 → 과장 → 부장 세 칸이 다 차면 결재 완료. 연속 승인일수록 칸이 빨라진다.

const RANKS = ['담당', '과장', '부장']
const PASS = 80
const RED = '#D2232A'
const SERIF = "'Noto Serif KR', serif"

/** 저장 모양. 예전 버전은 최고 정확도 숫자 하나만 저장했다 */
interface Rec {
  best: number
  /** 결재 완료한 공문 수 */
  done: number
  /** 최고 연속 승인 */
  combo: number
}
function load(raw: unknown): Rec {
  if (typeof raw === 'number') return { best: raw, done: 0, combo: 0 }
  if (raw && typeof raw === 'object') {
    const r = raw as Partial<Rec>
    return { best: Number(r.best) || 0, done: Number(r.done) || 0, combo: Number(r.combo) || 0 }
  }
  return { best: 0, done: 0, combo: 0 }
}

interface Imp {
  id: number
  acc: number
  rot: number
  leaving: boolean
  dots: { dx: number; dy: number; r: number }[]
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** 1초에 오가는 거리(반 바퀴 = 1). 연속 승인마다 빨라진다 */
const speedOf = (streak: number) => 0.45 + Math.min(streak, 6) * 0.06

/** 둥근 도장. 글자 하나면 크게, 둘이면 위아래로 */
function Seal({ chars, size, ink }: { chars: string; size: number; ink: string }) {
  const c = Array.from(chars)
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
      <g filter={`url(#${ink})`}>
        <circle cx="30" cy="30" r="26.4" fill="none" stroke={RED} strokeWidth="3.6" />
        <circle cx="30" cy="30" r="22" fill="none" stroke={RED} strokeWidth="1.1" />
        <g fill={RED} fontFamily={SERIF} fontWeight="900" textAnchor="middle">
          {c.length === 1 ? (
            <text x="30" y="39" fontSize="25">
              {c[0]}
            </text>
          ) : (
            <>
              <text x="30" y="28.5" fontSize="15.5">
                {c[0]}
              </text>
              <text x="30" y="45" fontSize="15.5">
                {c[1]}
              </text>
            </>
          )}
        </g>
      </g>
    </svg>
  )
}

/** 결재 도장 */
export function Stamp({ uid }: GameProps) {
  const [raw, setRaw] = useStored<unknown>(k('approval', uid), 0)
  const rec = load(raw)
  const ink = `ink${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  const [hit, setHit] = useState(false)
  const [imps, setImps] = useState<Imp[]>([])
  const [chain, setChain] = useState(0)
  const [streak, setStreak] = useState(0)
  const [doc, setDoc] = useState(0)
  const [final, setFinal] = useState(0)
  const [msg, setMsg] = useState('')

  const paper = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLDivElement>(null)
  const pos = useRef(0.5)
  const running = useRef(true)
  const speed = useRef(speedOf(0))
  const lockUntil = useRef(0)
  const chainRef = useRef(0)
  const streakRef = useRef(0)
  const auto = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms))
  }

  // 날인 칸 움직임. 리렌더 없이 transform만 바꾼다(60fps)
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const loop = (t: number) => {
      const dt = Math.min(t - last, 50) / 1000
      last = t
      if (running.current) pos.current = (pos.current + dt * speed.current) % 2
      const el = target.current
      const w = paper.current?.clientWidth ?? 300
      if (el) el.style.transform = `translate3d(${-Math.cos(Math.PI * pos.current) * (w / 2 - 34)}px, 0, 0)`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const list = timers.current
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(auto.current)
      list.forEach(clearTimeout)
    }
  }, [])

  /** 다음 공문(또는 다음 칸)으로 */
  const next = () => {
    clearTimeout(auto.current)
    setImps((list) => list.map((m) => ({ ...m, leaving: true })))
    later(260, () => setImps((list) => list.filter((m) => !m.leaving)))
    if (chainRef.current >= RANKS.length) {
      chainRef.current = 0
      setChain(0)
      setFinal(0)
      setDoc((d) => d + 1)
    }
    setHit(false)
    setMsg('')
    running.current = true
  }

  const act = () => {
    const now = performance.now()
    if (!running.current) {
      if (now >= lockUntil.current) next()
      return
    }
    running.current = false
    lockUntil.current = now + 380
    const u = -Math.cos(Math.PI * pos.current)
    const acc = Math.round(Math.max(0, 1 - Math.abs(u) * 1.6) * 100)
    const ok = acc >= PASS
    const reduced = reducedMotion()

    const n = reduced ? 0 : acc >= 95 ? 12 : ok ? 8 : 4
    const dots = Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2
      const d = 26 + Math.random() * 14
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.8, r: 1.5 + Math.random() * 2.5 }
    })
    setImps((list) => [...list.filter((m) => !m.leaving), { id: nextId(), acc, rot: -14 + Math.random() * 20, leaving: false, dots }])
    setHit(true)
    if (!reduced) {
      paper.current?.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(2px) scale(0.996)', offset: 0.35 }, { transform: 'translateY(0)' }],
        { duration: 200, delay: 90, easing: 'ease-out' },
      )
    }

    const nextStreak = ok ? streakRef.current + 1 : 0
    const nextChain = ok ? chainRef.current + 1 : 0
    streakRef.current = nextStreak
    chainRef.current = nextChain
    speed.current = speedOf(nextStreak)
    setStreak(nextStreak)
    setChain(nextChain)
    const complete = nextChain >= RANKS.length
    if (complete) setFinal(nextId())

    setRaw({ best: Math.max(rec.best, acc), done: rec.done + (complete ? 1 : 0), combo: Math.max(rec.combo, nextStreak) })
    setMsg(
      complete
        ? '부장님까지 결재 완료예요'
        : acc === 100
          ? '정확도 100%, 완벽해요'
          : acc >= 95
            ? `정확도 ${acc}%, 아주 반듯해요`
            : ok
              ? `정확도 ${acc}%, ${RANKS[nextChain - 1]} 승인이에요`
              : `정확도 ${acc}%, 반려됐어요`,
    )
    buzz(complete ? 35 : acc >= 95 ? 22 : ok ? 14 : 8)
    auto.current = setTimeout(next, complete ? 1700 : 1000)
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    act()
  }
  const side = [rec.done ? `완결 ${rec.done}건` : '', rec.best ? `최고 ${rec.best}%` : ''].filter(Boolean).join(' · ')

  return (
    <Card title="도장 찍기" side={side || undefined}>
      {/* 인주 번짐 필터. 이 카드의 모든 도장이 같이 쓴다 */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <filter id={ink} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" xChannelSelector="R" yChannelSelector="G" result="rough" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -4 0 0 0 3.1" result="speck" />
            <feComposite in="rough" in2="speck" operator="in" />
          </filter>
        </defs>
      </svg>

      <div className={s.stage} onPointerDown={onDown}>
        <div ref={paper} className={s.paper}>
          <div key={doc} className={doc ? s.docIn : undefined}>
            <div className={s.title}>공 문</div>
            <i className={s.bar} style={{ top: 30, width: 64 }} />
            <i className={s.bar} style={{ top: 37, width: 44 }} />

            {/* 결재란 */}
            <div className={s.table}>
              {RANKS.map((r, i) => (
                <div key={r} className={s.col}>
                  <span className={s.rank}>{r}</span>
                  <span className={`${s.sign} ${i === chain && !hit ? s.signNext : ''}`}>
                    {i < chain && (
                      <span className={s.mini}>
                        <Seal chars="인" size={24} ink={ink} />
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {streak >= 2 && (
            <span key={streak} className={s.combo}>
              연속 {streak}
            </span>
          )}

          <i className={s.guideTop} />
          <i className={s.guideBottom} />
          <div ref={target} className={`${s.target} ${hit ? s.targetHit : ''}`}>
            <span>날인</span>
          </div>

          {imps.map((m) => (
            <div key={m.id} className={`${s.imp} ${m.leaving ? s.leave : ''} ${m.acc < PASS ? s.smear : ''}`}>
              <i className={s.shadow} />
              {m.acc >= 95 && <i className={s.ring} />}
              <div className={s.press} style={{ '--r': `${m.rot}deg` } as CSSProperties}>
                <Seal chars={m.acc >= PASS ? '승인' : '반려'} size={58} ink={ink} />
              </div>
              {m.dots.map((d, i) => (
                <i key={i} className={s.dot} style={{ width: d.r * 2, height: d.r * 2, '--dx': `${d.dx}px`, '--dy': `${d.dy}px` } as CSSProperties} />
              ))}
            </div>
          ))}

          {final > 0 && (
            <div key={final} className={s.final}>
              <svg viewBox="0 0 132 44" width="132" height="44" aria-hidden="true">
                <g filter={`url(#${ink})`}>
                  <rect x="2" y="2" width="128" height="40" rx="3" fill="none" stroke={RED} strokeWidth="3.4" />
                  <rect x="6.5" y="6.5" width="119" height="31" rx="1.5" fill="none" stroke={RED} strokeWidth="1" />
                  <text x="66" y="29.5" fill={RED} fontFamily={SERIF} fontWeight="900" fontSize="18" letterSpacing="6" textAnchor="middle">
                    결재완료
                  </text>
                </g>
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className={s.foot}>
        <div className={s.msg} aria-live="polite">
          {msg || '날인 칸이 가운데 올 때 쾅 찍어요'}
        </div>
        <button type="button" className={`${g.btn} ${s.action}`} onPointerDown={onDown} onClick={(e) => e.detail === 0 && act()}>
          <span className={s.knob} aria-hidden="true" />쾅
        </button>
      </div>
    </Card>
  )
}
