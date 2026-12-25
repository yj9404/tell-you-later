import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, fmt, k, nextId, type GameProps } from './card.tsx'
import s from './hearts.module.css'

// 하트 모양 하나를 모든 하트가 같이 쓴다(이모지는 기기마다 달라 보여서 직접 그린다).
const HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
// 인스타그램 느낌 그라데이션 세 벌. 하트마다 하나를 고른다.
const GRADS = [
  ['#FEDA75', '#FA7E1E', '#D62976'],
  ['#FA7E1E', '#D62976', '#962FBF'],
  ['#FF7A9A', '#FF3B6B', '#E0245E'],
] as const
const DOTS = ['#FA7E1E', '#D62976', '#962FBF', '#FEDA75', '#FF3B6B', '#D62976', '#FA7E1E', '#962FBF']
const COMBO_GAP = 480 // 이 안에 다시 누르면 콤보가 이어진다(ms)

interface Heart {
  id: number
  x: number
  y: number
  size: number
  dx: number
  rot: number
  grad: number
}
interface Burst {
  id: number
  x: number
  y: number
  big: boolean
}

function HeartIcon({ fill, className }: { fill: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d={HEART} fill={fill} />
    </svg>
  )
}

/** DM: 아무 데나 눌러 하트 보내기. 빠르게 연타하면 콤보가 쌓인다 */
export function Hearts({ uid }: GameProps) {
  const [total, setTotal] = useStored(k('dm', uid), 0)
  const [bestCombo, setBestCombo] = useStored(k('dmc', uid), 0)
  const [hearts, setHearts] = useState<Heart[]>([])
  const [bursts, setBursts] = useState<Burst[]>([])
  const [combo, setCombo] = useState(0)
  const [big, setBig] = useState(0) // 큰 하트가 뜰 때마다 바뀌는 값(0이면 없음)
  const [note, setNote] = useState('')
  const totalRef = useRef(total)
  const comboRef = useRef(0)
  const bestRef = useRef(bestCombo)
  const last = useRef(0)
  const comboTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const gid = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  useEffect(
    () => () => {
      clearTimeout(comboTimer.current)
      clearTimeout(noteTimer.current)
    },
    [],
  )

  const showNote = (text: string) => {
    clearTimeout(noteTimer.current)
    setNote(text)
    noteTimer.current = setTimeout(() => setNote(''), 1300)
  }

  const send = (x: number, y: number) => {
    const now = performance.now()
    const c = now - last.current < COMBO_GAP ? comboRef.current + 1 : 1
    last.current = now
    comboRef.current = c
    setCombo(c)
    clearTimeout(comboTimer.current)
    comboTimer.current = setTimeout(() => {
      comboRef.current = 0
      setCombo(0)
    }, COMBO_GAP + 260)
    if (c > bestRef.current) {
      bestRef.current = c
      setBestCombo(c)
    }

    const n = totalRef.current + 1
    totalRef.current = n
    setTotal(n)

    // 콤보가 쌓일수록 하트가 커지고, 5콤보부터는 작은 하트가 하나 더 나간다.
    const size = Math.min(46, 26 + c * 1.2)
    const one = (scale: number): Heart => ({
      id: nextId(),
      x: x + (scale < 1 ? (Math.random() - 0.5) * 34 : 0),
      y: y + (scale < 1 ? 6 : 0),
      size: size * scale,
      dx: (Math.random() - 0.5) * 60,
      rot: (Math.random() - 0.5) * 30,
      grad: Math.floor(Math.random() * GRADS.length),
    })
    const add = c >= 5 ? [one(1), one(0.55)] : [one(1)]
    setHearts((h) => [...h.slice(-24), ...add])

    const milestone = c % 10 === 0 || n % 100 === 0
    setBursts((b) => [...b.slice(-6), { id: nextId(), x, y, big: milestone }])
    if (milestone) {
      setBig(nextId())
      showNote(n % 100 === 0 ? `${fmt(n)}번째 하트예요` : `${c}콤보!`)
      buzz(24)
    } else {
      buzz(c >= 5 ? 6 : 8)
    }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    send(e.clientX - r.left, e.clientY - r.top)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    send(r.width / 2, r.height / 2)
  }

  const removeHeart = (id: number) => setHearts((all) => all.filter((h) => h.id !== id))
  const removeBurst = (id: number) => setBursts((all) => all.filter((b) => b.id !== id))

  return (
    <Card title="하트 보내기" side={bestCombo >= 3 ? `최고 ${bestCombo}콤보` : undefined}>
      <div className={s.stage} role="button" tabIndex={0} aria-label={`하트 보내기, 지금까지 ${fmt(total)}개`} onPointerDown={onDown} onKeyDown={onKey}>
        {/* 그라데이션 정의. 하트들이 url(#…)로 가져다 쓴다 */}
        <svg width="0" height="0" className={s.defs} aria-hidden="true">
          <defs>
            {GRADS.map((g, i) => (
              <linearGradient key={i} id={`${gid}g${i}`} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor={g[0]} />
                <stop offset="0.55" stopColor={g[1]} />
                <stop offset="1" stopColor={g[2]} />
              </linearGradient>
            ))}
          </defs>
        </svg>

        {/* 처음엔 빈 하트 윤곽과 안내, 그 뒤엔 보낸 개수 */}
        {total === 0 ? (
          <div className={s.idle}>
            <svg className={s.outline} viewBox="0 0 24 24" aria-hidden="true">
              <path d={HEART} fill="none" stroke="#262626" strokeWidth="1.6" />
            </svg>
            <span>아무 데나 눌러 보세요</span>
          </div>
        ) : (
          <div className={s.count}>
            <HeartIcon fill={`url(#${gid}g1)`} className={s.countIcon} />
            <span key={total} className={s.countNum}>
              {fmt(total)}
            </span>
          </div>
        )}

        {combo >= 3 && (
          <div key={combo} className={s.combo}>
            <b>{combo}</b>콤보
          </div>
        )}

        {big > 0 && (
          <div key={big} className={s.big} onAnimationEnd={(e) => e.target === e.currentTarget && setBig(0)}>
            <HeartIcon fill={`url(#${gid}g0)`} />
          </div>
        )}
        {note && (
          <div key={note} className={s.note}>
            {note}
          </div>
        )}

        {bursts.map((b) => (
          <div key={b.id} className={`${s.burst} ${b.big ? s.burstBig : ''}`} style={{ left: b.x, top: b.y }}>
            <span className={s.ring} onAnimationEnd={() => removeBurst(b.id)} />
            {DOTS.map((c, i) => (
              <i key={i} className={s.dot} style={{ background: c, ['--a' as string]: `${i * 45 + 20}deg` }} />
            ))}
          </div>
        ))}

        {hearts.map((h) => (
          <div
            key={h.id}
            className={s.heart}
            style={{ left: h.x, top: h.y, width: h.size, height: h.size, marginLeft: -h.size / 2, marginTop: -h.size / 2, ['--dx' as string]: `${h.dx}px`, ['--r' as string]: `${h.rot}deg` }}
            onAnimationEnd={(e) => e.target === e.currentTarget && removeHeart(h.id)}
          >
            <HeartIcon fill={`url(#${gid}g${h.grad})`} className={s.wobble} />
          </div>
        ))}
      </div>
    </Card>
  )
}
