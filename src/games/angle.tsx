import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import g from './games.module.css'
import s from './angle.module.css'

// 군대 보고서: 못에 걸린 보고서가 진자처럼 흔들린다. 수평이 되는 순간 멈춰 각을 잡는다.
// 1.5° 안이면 성공, 연속 성공할수록 빨리 흔들린다. 아래 수평계 기포가 기울기를 보여 준다.

const GOOD = 1.5
const PERFECT = 0.5

/** 저장 모양. 예전 버전은 최고 기록(도) 하나만 저장했다 */
interface Rec {
  best: number | null
  /** 최고 연속 성공 */
  streak: number
}
function load(raw: unknown): Rec {
  if (typeof raw === 'number') return { best: raw, streak: 0 }
  if (raw && typeof raw === 'object') {
    const r = raw as Partial<Rec>
    return { best: typeof r.best === 'number' ? r.best : null, streak: Number(r.streak) || 0 }
  }
  return { best: null, streak: 0 }
}

type Grade = 'perfect' | 'good' | 'meh' | 'bad'
const gradeOf = (a: number): Grade => (a < PERFECT ? 'perfect' : a < GOOD ? 'good' : a < 4 ? 'meh' : 'bad')
const LINE: Record<Grade, (a: number) => string> = {
  perfect: (a) => `${a}°, 칼각입니다!`,
  good: (a) => `${a}°, 각 잡혔습니다`,
  meh: (a) => `${a}°, 조금 삐뚤어졌습니다`,
  bad: (a) => `${a}°, 다시 잡겠습니다`,
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** 1초에 흔들리는 횟수. 연속 성공마다 빨라진다 */
const freqOf = (streak: number) => 0.42 + Math.min(streak, 8) * 0.05

/** 군대 보고서 각 잡기 */
export function Angle({ uid }: GameProps) {
  const [raw, setRaw] = useStored<unknown>(k('report', uid), null)
  const rec = load(raw)

  const [stopped, setStopped] = useState<number | null>(null)
  const [streak, setStreak] = useState(0)
  const [burst, setBurst] = useState(0)

  const sheet = useRef<HTMLDivElement>(null)
  const swing = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  // 진자 상태: run(흔들림) → settle(멈춘 뒤 잠깐 떨림) → stop
  const mode = useRef<'run' | 'settle' | 'stop'>('run')
  const t = useRef(Math.random() * 3)
  const amp = useRef(22)
  const freq = useRef(freqOf(0))
  const deg = useRef(0)
  const stopDeg = useRef(0)
  const settleAt = useRef(0)
  const lockUntil = useRef(0)
  const streakRef = useRef(0)
  const auto = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(now - last, 50) / 1000
      last = now
      if (mode.current === 'run') {
        t.current += dt
        deg.current = amp.current * Math.sin(2 * Math.PI * freq.current * t.current)
      } else if (mode.current === 'settle') {
        // 멈춘 자리에서 짧게 떨리다 선다
        const e = now - settleAt.current
        deg.current = stopDeg.current + 1.3 * Math.exp(-e / 110) * Math.sin(e / 30)
        if (e > 450) {
          mode.current = 'stop'
          deg.current = stopDeg.current
        }
      }
      const d = deg.current
      if (sheet.current) sheet.current.style.transform = `rotate(${d}deg)`
      // 기포는 높은 쪽으로 간다(시계 방향으로 기울면 왼쪽)
      if (bubble.current) bubble.current.style.transform = `translate3d(${Math.max(-1, Math.min(1, -d / 12)) * 44}px, 0, 0)`
      if (readout.current) readout.current.textContent = `${Math.abs(d).toFixed(1)}°`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(auto.current)
    }
  }, [])

  const resume = () => {
    clearTimeout(auto.current)
    amp.current = 18 + Math.random() * 6
    t.current = Math.random() * 3
    mode.current = 'run'
    setStopped(null)
  }

  const act = () => {
    const now = performance.now()
    if (mode.current !== 'run') {
      if (now >= lockUntil.current) resume()
      return
    }
    const d = deg.current
    const a = Math.round(Math.abs(d) * 10) / 10
    const grade = gradeOf(a)
    const ok = a < GOOD
    const reduced = reducedMotion()
    stopDeg.current = d
    settleAt.current = now
    mode.current = reduced ? 'stop' : 'settle'
    lockUntil.current = now + 400

    const nextStreak = ok ? streakRef.current + 1 : 0
    streakRef.current = nextStreak
    freq.current = freqOf(nextStreak)
    setStreak(nextStreak)
    setStopped(a)
    if (ok && !reduced) setBurst(nextId())
    if (grade === 'bad' && !reduced) {
      swing.current?.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
        { duration: 300, easing: 'ease-out' },
      )
    }
    setRaw({ best: rec.best === null || a < rec.best ? a : rec.best, streak: Math.max(rec.streak, nextStreak) })
    buzz(grade === 'perfect' ? 30 : ok ? 18 : 8)
    auto.current = setTimeout(resume, ok ? 1500 : 1300)
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    act()
  }

  const grade = stopped === null ? null : gradeOf(stopped)
  const ok = grade === 'perfect' || grade === 'good'
  const side = [rec.best !== null ? `최고 ${rec.best}°` : '', rec.streak >= 2 ? `연속 ${rec.streak}` : ''].filter(Boolean).join(' · ')

  return (
    <Card title="보고서 각 잡기" side={side || undefined}>
      <div className={s.stage} onPointerDown={onDown}>
        <span ref={readout} className={`${s.readout} ${ok ? s.readoutOk : ''}`}>
          0.0°
        </span>
        {streak >= 2 && (
          <span key={streak} className={s.streak}>
            연속 {streak}
          </span>
        )}

        <i className={s.nail} />
        <div ref={swing} className={s.swing}>
          <div ref={sheet} className={s.sheet}>
            <i className={s.clip} />
            {/* 문서 머리: 등록 정보와 결재란 */}
            <div className={s.head}>
              <i className={s.grid} />
              <i className={s.boxes} />
            </div>
            <div className={s.titleBox}>
              <i className={s.blue} />
              <span className={s.title}>보 고 서</span>
              <i className={s.blue} />
            </div>
            <span className={s.h2}>□ 상황</span>
            <i className={s.text} style={{ top: 48, width: '76%' }} />
            <i className={s.text} style={{ top: 54, width: '64%' }} />
            <i className={s.text} style={{ top: 60, width: '70%' }} />
            <i className={s.star} style={{ top: 65, width: '42%' }} />
            {ok && stopped !== null && (
              <span key={burst} className={`${s.seal} ${grade === 'perfect' ? s.sealGold : ''}`}>
                {grade === 'perfect' ? '칼각' : '각 잡힘'}
              </span>
            )}
          </div>
        </div>

        {burst > 0 && ok && (
          <div key={burst} className={s.burst} aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ '--a': `${i * 30 + 15}deg`, animationDelay: `${i % 2 ? 40 : 0}ms` } as CSSProperties} />
            ))}
          </div>
        )}

        {/* 수평계 */}
        <div className={`${s.level} ${ok ? s.levelOk : ''}`}>
          <div className={s.vial}>
            <i className={s.mark} />
            <div ref={bubble} className={s.bubble} />
          </div>
        </div>
      </div>

      <div className={s.foot}>
        <div className={s.msg} aria-live="polite">
          {stopped === null ? '수평이 되는 순간 멈추십시오' : LINE[gradeOf(stopped)](stopped)}
        </div>
        <button type="button" className={`${g.btn} ${s.action}`} onPointerDown={onDown} onClick={(e) => e.detail === 0 && act()}>
          {stopped === null ? '정지' : '다시'}
        </button>
      </div>
    </Card>
  )
}
