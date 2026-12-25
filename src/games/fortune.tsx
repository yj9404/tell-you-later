import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { buzz, today, useStored } from './shared.ts'
import { FORTUNES } from './lines.ts'
import { Card, nextId } from './card.tsx'
import whole from '../themes/cookie/fortune-cookie.webp'
import left from '../themes/cookie/cookie-left.webp'
import right from '../themes/cookie/cookie-right.webp'
import s from './fortune.module.css'

// 포춘쿠키: 하루 한 번 쿠키를 톡톡 두드려 깨고 오늘의 운세 쪽지를 꺼낸다. 쿠키 그림은 테마 그림을 그대로 쓴다.

const TAPS = 3
// 쿠키 그림(600×497) 위 금이 가는 선. 두드릴 때마다 한 줄씩 더 그어진다.
const CRACKS = [
  'M394 66 L378 96 L398 118 L382 142',
  'M382 142 L366 170 L390 192 L372 216 M390 192 L424 202 L440 226',
  'M372 216 L358 248 L378 272 L354 304 M366 170 L334 160 L312 178',
]
// 부스러기: 가로로 튀는 거리, 솟는 높이, 크기, 회전
const CRUMBS = Array.from({ length: 12 }, (_, i) => ({
  dx: (i % 2 ? 1 : -1) * (14 + ((i * 17) % 40)),
  up: -(14 + ((i * 11) % 26)),
  size: 5 + (i % 4),
  r: (i % 2 ? 1 : -1) * (90 + i * 25),
}))
// 깨질 때 퍼지는 빛줄기 방향
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315]

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

interface Crumbs {
  id: number
  n: number
}

export function Fortune() {
  const [got, setGot] = useStored<{ day: string; i: number } | null>('tyl.g.fortune', null)
  const [taps, setTaps] = useState(0)
  const [fresh, setFresh] = useState(false) // 방금 깼으면 펼쳐지는 동작을 보여 준다
  const [crumbs, setCrumbs] = useState<Crumbs[]>([])
  const cookie = useRef<HTMLSpanElement>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const todayKey = today()
  const has = got?.day === todayKey

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const t of pending) clearTimeout(t)
      pending.clear()
    }
  }, [])

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }

  const spill = (n: number) => {
    if (reduced()) return
    const id = nextId()
    setCrumbs((cur) => [...cur.slice(-2), { id, n }])
    later(() => setCrumbs((cur) => cur.filter((c) => c.id !== id)), 800)
  }

  const knock = () => {
    if (has || taps >= TAPS) return
    const n = taps + 1
    setTaps(n)
    spill(n === TAPS ? 12 : 5)
    if (!reduced()) {
      const dir = n % 2 ? 1 : -1
      cookie.current?.animate(
        [
          { transform: 'scale(1)' },
          { transform: `scale(1.1, 0.86) rotate(${dir * 5}deg)` },
          { transform: `scale(0.95, 1.06) rotate(${-dir * 3}deg)` },
          { transform: 'scale(1)' },
        ],
        { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' },
      )
    }
    if (n < TAPS) {
      buzz(8 + n * 6)
      return
    }
    // 마지막 금이 그어지는 걸 잠깐 보여 주고 갈라진다
    buzz(35)
    later(() => {
      setFresh(true)
      setGot({ day: todayKey, i: Math.floor(Math.random() * FORTUNES.length) })
    }, reduced() ? 0 : 220)
  }

  // 누르는 즉시 반응하도록 pointerdown을 쓰고, 키보드는 따로 받는다
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (!e.repeat) knock()
  }

  return (
    <Card title="오늘의 운세" side={has ? '내일 또 뽑을 수 있어요' : undefined}>
      <div className={`${s.stage} ${fresh ? s.fresh : ''}`}>
        {has ? (
          <>
            <img src={left} alt="" className={`${s.half} ${s.left}`} draggable={false} />
            <img src={right} alt="" className={`${s.half} ${s.right}`} draggable={false} />
            {fresh && (
              <span className={s.rays} aria-hidden="true">
                {RAYS.map((a) => (
                  <span key={a} style={{ '--a': `${a}deg` } as CSSProperties} />
                ))}
              </span>
            )}
            <div className={s.paper} role="note">
              <span className={s.tick} aria-hidden="true" />
              <p className={s.text}>{FORTUNES[got.i % FORTUNES.length]}</p>
            </div>
          </>
        ) : (
          <>
            <span className={s.box}>
              <button type="button" className={s.cookieBtn} onPointerDown={knock} onKeyDown={onKey} aria-label={`쿠키 두드리기. ${TAPS - taps}번 남았어요`}>
                <span ref={cookie} className={`${s.cookie} ${taps === 0 ? s.idle : ''}`}>
                  <img src={whole} alt="" draggable={false} />
                  <svg viewBox="0 0 600 497" aria-hidden="true">
                    {CRACKS.map((d, i) => (
                      <path key={i} d={d} pathLength={1} className={i < taps ? s.on : ''} />
                    ))}
                  </svg>
                </span>
              </button>
              {crumbs.map((c) => (
                <span key={c.id} className={s.crumbs} aria-hidden="true">
                  {CRUMBS.slice(0, c.n).map((p, i) => (
                    <span key={i} style={{ '--dx': `${p.dx}px`, '--up': `${p.up}px`, '--r': `${p.r}deg`, width: p.size, height: p.size } as CSSProperties} />
                  ))}
                </span>
              ))}
            </span>
            <span className={s.hint} aria-hidden="true">
              톡톡 두드려 깨 보세요
              <span className={s.pips}>
                {Array.from({ length: TAPS }, (_, i) => (
                  <span key={i} className={i < taps ? s.pipOn : ''} />
                ))}
              </span>
            </span>
          </>
        )}
      </div>
    </Card>
  )
}
