import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './plane.module.css'

// 항공 봉투: 꾹 눌러 힘을 모았다 놓으면 종이비행기가 포물선을 그리며 날아간다.
// 비행은 간단한 종이비행기 물리(중력 + 속도에 비례하는 양력·항력 + 바람)로 계산한다.
// 매 프레임 React를 다시 그리지 않고 ref로 transform·path만 바꾼다.

const W = 320 // 무대 좌표계 너비(viewBox). 실제 크기는 CSS로 늘린다
const H = 124
const GROUND = 104 // 땅의 y
const SCALE = 7.2 // 1m = 7.2px. 40m까지 한 화면에 들어온다
const START_X = 18
const START_H = 1.6 // 손에서 놓는 높이(m)
const LAUNCH_DEG = 16
const LIFT = 0.25
const DRAG = 0.06
const G = 9.8
const MAX_M = 40

type Phase = 'ready' | 'charging' | 'flying' | 'landed'

const toX = (m: number) => START_X + m * SCALE
const toY = (m: number) => GROUND - m * SCALE

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function randWind(): number {
  return Math.round((Math.random() * 3 - 1.5) * 10) / 10
}

export function Plane({ uid }: GameProps) {
  const [best, setBest] = useStored(k('air', uid), 0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [dist, setDist] = useState(0)
  const [wind, setWind] = useState(randWind)
  const [record, setRecord] = useState(false)
  // 무대 비율에 맞춰 viewBox 너비를 늘린다(높이는 H 고정, 1m 크기도 고정)
  const [vw, setVw] = useState(W)
  const stage = useRef<HTMLDivElement>(null)

  const plane = useRef<SVGGElement>(null)
  const trail = useRef<SVGPathElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const label = useRef<SVGTextElement>(null)
  const power = useRef(0)
  const raf = useRef(0)
  const bestRef = useRef(best)
  const windRef = useRef(wind)
  bestRef.current = best

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  useEffect(() => {
    const el = stage.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (el.clientHeight) setVw(Math.max(W, Math.round((el.clientWidth * H) / el.clientHeight)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 비행기 위치와 기울기(위로 들수록 +)
  const place = (x: number, y: number, deg: number) => {
    plane.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-deg).toFixed(1)})`)
  }

  useEffect(() => {
    if (phase === 'ready') place(toX(0), toY(START_H), LAUNCH_DEG)
  }, [phase])

  const startCharge = (e: PointerEvent<HTMLElement>) => {
    if (phase === 'flying' || phase === 'charging') return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    cancelAnimationFrame(raf.current)
    if (phase === 'landed') {
      const w = randWind()
      windRef.current = w
      setWind(w)
      setRecord(false)
    }
    trail.current?.setAttribute('d', '')
    setPhase('charging')
    const t0 = performance.now()
    const loop = (t: number) => {
      // 0 → 1 → 0을 오간다. 가득 찼을 때 놓을수록 멀리 간다
      const ph = (((t - t0) / 1000) * 1.15) % 2
      const p = ph < 1 ? ph : 2 - ph
      power.current = p
      if (meter.current) {
        meter.current.style.transform = `scaleX(${p.toFixed(3)})`
        meter.current.parentElement?.classList.toggle(s.hot, p > 0.9)
      }
      // 던지기 전에 뒤로 젖힌다
      place(toX(0) - p * 6, toY(START_H) + p * 3, LAUNCH_DEG + p * 14)
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    buzz(6)
  }

  const release = () => {
    if (phase !== 'charging') return
    cancelAnimationFrame(raf.current)
    meter.current?.parentElement?.classList.remove(s.hot)
    fly(power.current)
  }

  const fly = (p: number) => {
    setPhase('flying')
    buzz(12)
    const wind = windRef.current
    const v0 = 4.5 + p * 10.5
    const a = (LAUNCH_DEG * Math.PI) / 180
    let x = 0
    let y = START_H
    let vx = v0 * Math.cos(a)
    let vy = v0 * Math.sin(a)
    let last = performance.now()
    let landed = false
    let slide = 0
    const pts: string[] = [`M${toX(0).toFixed(1)} ${toY(START_H).toFixed(1)}`]
    const wobble = !reduced()
    const step = (t: number) => {
      // 탭이 백그라운드에 있다 돌아와도 튀지 않게 한 프레임 시간을 자른다
      const dt = Math.min(0.033, (t - last) / 1000)
      last = t
      if (!landed) {
        const rx = vx - wind
        const sp = Math.hypot(rx, vy) || 1e-6
        const ux = rx / sp
        const uy = vy / sp
        // 너무 들리면 실속해서 양력이 줄어든다(종이비행기가 고꾸라지는 순간)
        const lift = LIFT * sp * sp * (Math.atan2(vy, rx) > 0.7 ? 0.2 : 1)
        const drag = DRAG * sp * sp
        vx += (-drag * ux - lift * uy) * dt
        vy += (-drag * uy + lift * ux - G) * dt
        x += vx * dt
        y += vy * dt
        if (y <= 0) {
          y = 0
          landed = true
          slide = Math.max(0, vx) * 0.12
          buzz(10)
        }
      } else {
        // 땅에 닿은 뒤 조금 미끄러진다
        const d = Math.min(slide, 2.5 * dt)
        x += d
        slide -= d
      }
      const px = toX(Math.min(Math.max(x, 0), MAX_M + 2))
      const py = toY(y)
      const deg = landed ? -4 : (Math.atan2(vy, vx) * 180) / Math.PI + (wobble ? Math.sin(t / 90) * 2 : 0)
      place(px, py, deg)
      if (!landed) {
        pts.push(`L${px.toFixed(1)} ${py.toFixed(1)}`)
        trail.current?.setAttribute('d', pts.join(''))
      }
      if (label.current) {
        label.current.setAttribute('x', Math.min(px, vw - 22).toFixed(1))
        label.current.setAttribute('y', Math.max(py - (landed ? 26 : 14), 10).toFixed(1))
        label.current.textContent = `${Math.max(0, x).toFixed(1)}m`
      }
      if (landed && slide <= 0.001) {
        const m = Math.round(Math.max(0, x) * 10) / 10
        setDist(m)
        const isBest = m > bestRef.current
        setRecord(isBest)
        if (isBest) {
          setBest(m)
          buzz(25)
        }
        setPhase('landed')
        return
      }
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }

  const msg =
    phase === 'ready'
      ? '꾹 눌렀다가 힘이 가득 찼을 때 놓으세요'
      : phase === 'charging'
        ? '가득 찼을 때 놓으세요'
        : phase === 'flying'
          ? '날아가는 중…'
          : record
            ? `${dist}m, 최고 기록이에요!`
            : `${dist}m 날았어요`

  const hold = {
    onPointerDown: startCharge,
    onPointerUp: release,
    onPointerCancel: release,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  }

  return (
    <Card title="종이비행기 날리기" side={best ? `최고 ${best}m` : undefined}>
      <div ref={stage} className={s.stage} {...hold}>
        <svg className={s.svg} viewBox={`0 0 ${vw} ${H}`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
          <defs>
            <linearGradient id="tyl-air-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d9e3f2" />
              <stop offset="1" stopColor="#f3f5f8" />
            </linearGradient>
          </defs>
          <rect width={vw} height={H} fill="url(#tyl-air-sky)" />
          <g className={s.clouds} fill="#ffffff">
            <ellipse cx="70" cy="26" rx="18" ry="7" />
            <ellipse cx="82" cy="22" rx="12" ry="7" />
            <ellipse cx="230" cy="18" rx="16" ry="6" />
            <ellipse cx="242" cy="15" rx="10" ry="6" />
          </g>
          {/* 땅과 거리 눈금 */}
          <rect y={GROUND} width={vw} height={H - GROUND} fill="#e3e7ec" />
          <line x1="0" x2={vw} y1={GROUND} y2={GROUND} stroke="#1e3a7b" strokeOpacity="0.35" strokeDasharray="3 4" />
          {[10, 20, 30, 40].map((m) => (
            <g key={m}>
              <line x1={toX(m)} x2={toX(m)} y1={GROUND} y2={GROUND + 4} stroke="#1e3a7b" strokeOpacity="0.5" />
              <text x={toX(m)} y={GROUND + 14} className={s.tick}>
                {m}m
              </text>
            </g>
          ))}
          {/* 최고 기록 깃발 */}
          {best > 0 && (
            <g transform={`translate(${toX(Math.min(best, MAX_M + 2)).toFixed(1)} ${GROUND})`}>
              <line y2="-20" stroke="#c8322b" strokeWidth="1.2" />
              <path d="M0 -20 L10 -16.5 L0 -13 Z" fill="#c8322b" />
            </g>
          )}
          <path ref={trail} className={s.trail} d="" />
          {/* 종이비행기: 원점이 무게중심, 오른쪽을 본다 */}
          <g ref={plane} transform={`translate(${toX(0)} ${toY(START_H)}) rotate(${-LAUNCH_DEG})`}>
            <g transform="scale(1.4)">
            <path d="M12 0 L-10 -6 L-4 0 Z" fill="#ffffff" stroke="#1e3a7b" strokeWidth="1" strokeLinejoin="round" />
            <path d="M12 0 L-4 0 L-9 5 Z" fill="#c9d3e3" stroke="#1e3a7b" strokeWidth="1" strokeLinejoin="round" />
            <path d="M12 0 L-10 -6" stroke="#c8322b" strokeWidth="1" />
            </g>
          </g>
          {(phase === 'flying' || phase === 'landed') && <text ref={label} className={s.dist} />}
        </svg>
        <span className={s.wind}>바람 {wind === 0 ? '없음' : `${wind > 0 ? '→' : '←'} ${Math.abs(wind).toFixed(1)}`}</span>
      </div>
      <div className={s.footer}>
        <div className={s.meterBox}>
          <div ref={meter} className={s.meter} />
        </div>
        <span className={s.msg}>{msg}</span>
      </div>
      <button type="button" className={s.btn} disabled={phase === 'flying'} {...hold}>
        {phase === 'charging' ? '놓으면 날아가요' : phase === 'landed' ? '다시 날리기' : '꾹 눌러 힘 모으기'}
      </button>
    </Card>
  )
}
