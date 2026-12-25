import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './shell.module.css'

// 책 한 권: 책갈피 든 책을 봐 두고, 세 권이 섞인 뒤 그 책을 고른다. 맞힐수록 빨라진다.

// 천 표지 색. 테마 기본색(진초록)과 어울리는 양장본 색
const COVERS = ['#1F4D3A', '#7A2833', '#243A63']
/** 책이 서는 자리(0~2)의 translateX. 책 폭이 무대의 20%라 자리 간격은 책 폭의 166.7%다 */
const at = (slot: number) => `translateX(${33.33 + slot * 166.67}%)`
const atMid = (a: number, b: number) => `translateX(${33.33 + ((a + b) / 2) * 166.67}%)`
// 맞혔을 때 반짝이 방향
const GLINTS = Array.from({ length: 10 }, (_, i) => ({ a: -90 + (i - 4.5) * 22, d: 26 + (i % 3) * 8 }))

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

type Phase = 'ready' | 'show' | 'shuffle' | 'pick' | 'result'

export function Shell({ uid }: GameProps) {
  const [best, setBest] = useStored(k('color', uid), 0)
  const [streak, setStreak] = useState(0)
  const [slots, setSlots] = useState([0, 1, 2]) // slots[책] = 자리
  const [mark, setMark] = useState(() => Math.floor(Math.random() * 3))
  const [phase, setPhase] = useState<Phase>('ready')
  const [picked, setPicked] = useState<number | null>(null)
  const [reveal, setReveal] = useState(false) // 틀렸을 때 정답 책갈피를 보여 준다
  const [round, setRound] = useState(0) // 판마다 글씨·반짝이를 새로 띄우는 용도

  const books = useRef<(HTMLButtonElement | null)[]>([])
  const inner = useRef<(HTMLSpanElement | null)[]>([])
  const slotsRef = useRef(slots)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const t of pending) clearTimeout(t)
      pending.clear()
    }
  }, [])

  /** 두 자리를 맞바꾼다. 한 권은 위로, 한 권은 아래로 호를 그리며 지나간다 */
  const swap = (dur: number) => {
    const cur = slotsRef.current
    const sa = Math.floor(Math.random() * 3)
    const sb = (sa + 1 + Math.floor(Math.random() * 2)) % 3
    const a = cur.indexOf(sa)
    const b = cur.indexOf(sb)
    const next = [...cur]
    next[a] = sb
    next[b] = sa
    slotsRef.current = next
    setSlots(next)
    if (reduced()) return
    const far = Math.abs(sa - sb) === 2 ? 1.4 : 1
    const fly = (i: number, from: number, to: number, over: boolean) => {
      const el = books.current[i]
      if (!el) return
      const lift = over ? -20 * far : 8 * far
      const tilt = (to > from ? 1 : -1) * (over ? 7 : -4)
      el.style.zIndex = over ? '3' : '1'
      const anim = el.animate(
        [
          { transform: `${at(from)} translateY(0) rotate(0deg) scale(1)` },
          { transform: `${atMid(from, to)} translateY(${lift}px) rotate(${tilt}deg) scale(${over ? 1.06 : 0.92})`, offset: 0.5 },
          { transform: `${at(to)} translateY(0) rotate(0deg) scale(1)` },
        ],
        { duration: dur, easing: 'cubic-bezier(.45,.05,.35,1)' },
      )
      anim.onfinish = () => (el.style.zIndex = '')
    }
    fly(a, sa, sb, true)
    fly(b, sb, sa, false)
  }

  // 보여 주기 → 섞기 → 고르기
  useEffect(() => {
    if (phase === 'show') {
      later(() => setPhase('shuffle'), reduced() ? 1200 : 1100)
      return
    }
    if (phase !== 'shuffle') return
    const swaps = 5 + Math.min(streak, 7)
    const dur = reduced() ? 260 : Math.max(240, 420 - streak * 26)
    let n = 0
    const step = () => {
      swap(dur)
      n += 1
      if (n < swaps) later(step, dur + 40)
      else later(() => setPhase('pick'), dur + 120)
    }
    later(step, 250)
    // later와 swap은 매 렌더 새로 만들어지지만 같은 ref를 쓰므로 phase만 본다
  }, [phase])

  const start = () => {
    setPicked(null)
    setReveal(false)
    setMark(Math.floor(Math.random() * 3))
    setPhase('show')
    setRound((r) => r + 1)
    buzz(6)
  }

  const choose = (book: number) => {
    if (phase !== 'pick') return
    setPicked(book)
    setPhase('result')
    if (book === mark) {
      const s2 = streak + 1
      setStreak(s2)
      if (s2 > best) setBest(s2)
      buzz(s2 % 5 === 0 ? 30 : 14)
    } else {
      setStreak(0)
      buzz(40)
      const el = inner.current[book]
      if (el && !reduced()) {
        el.animate(
          [{ transform: 'translateY(-8px) rotate(0)' }, { transform: 'translateY(-8px) rotate(-5deg)' }, { transform: 'translateY(-8px) rotate(4deg)' }, { transform: 'translateY(-8px) rotate(-2deg)' }, { transform: 'translateY(-8px) rotate(0)' }],
          { duration: 360, easing: 'ease-out' },
        )
      }
      later(() => setReveal(true), 420)
    }
  }

  const onKey = (e: KeyboardEvent, book: number) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    choose(book)
  }

  const win = phase === 'result' && picked === mark
  const ribbonUp = (book: number) => book === mark && (phase === 'show' || (phase === 'result' && (picked === mark || reveal)))
  const lifted = (book: number) => phase === 'result' && (book === picked || (reveal && book === mark))
  const text =
    phase === 'ready'
      ? '책갈피 든 책을 찾아보세요'
      : phase === 'show'
        ? '이 책이에요'
        : phase === 'shuffle'
          ? '섞는 중이에요'
          : phase === 'pick'
            ? '어느 책일까요?'
            : win
              ? `맞혔어요! ${streak}연속`
              : '아쉬워요, 이 책이었어요'

  return (
    <Card title="책갈피 찾기" side={best ? `최고 ${best}연속` : undefined}>
      <div className={`${s.stage} ${phase === 'pick' ? s.picking : ''}`}>
        <span className={s.shelf} aria-hidden="true" />
        {[0, 1, 2].map((book) => (
          <button
            key={book}
            ref={(el) => {
              books.current[book] = el
            }}
            type="button"
            className={s.book}
            aria-label={`${slots[book] + 1}번째 책`}
            disabled={phase !== 'pick'}
            style={{ transform: at(slots[book]) }}
            onPointerDown={() => choose(book)}
            onKeyDown={(e) => onKey(e, book)}
          >
            <span
              ref={(el) => {
                inner.current[book] = el
              }}
              className={`${s.inner} ${lifted(book) ? s.lifted : ''}`}
              style={{ '--bob': `${slots[book] * -0.25}s` } as CSSProperties}
            >
              <span className={`${s.ribbon} ${ribbonUp(book) ? s.up : ''}`} />
              <span className={s.pages} />
              <span className={s.cover} style={{ background: COVERS[book] }}>
                <span className={s.cloth} />
                <span className={s.spine} />
                <span className={s.title}>
                  <span />
                  <span />
                </span>
                <span className={s.band} />
              </span>
            </span>
          </button>
        ))}
        {win && !reduced() && (
          <span key={round} className={s.glints} style={{ left: `${((slots[mark] * 2 + 1) / 6) * 100}%` }} aria-hidden="true">
            {GLINTS.map((g, i) => (
              <span key={i} style={{ '--a': `${g.a}deg`, '--d': `${g.d}px` } as CSSProperties} />
            ))}
          </span>
        )}
      </div>
      <div className={s.foot}>
        <span key={`${phase}${round}`} className={`${s.msg} ${phase === 'result' ? (win ? s.good : s.bad) : ''}`}>
          {text}
        </span>
        {(phase === 'ready' || phase === 'result') && (
          <button type="button" className={s.btn} onClick={start}>
            {phase === 'ready' ? '시작' : win ? '다음 판' : '다시 하기'}
          </button>
        )}
      </div>
    </Card>
  )
}
