import { useEffect, useState } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

const BOOK_COLORS = ['#f4a261', '#2a9d8f', '#e76f51']

/** 책 한 권: 섞이는 책 세 권 중 책갈피 든 책 찾기 */
export function Shell({ uid }: GameProps) {
  const [best, setBest] = useStored(k('color', uid), 0)
  const [streak, setStreak] = useState(0)
  const [slots, setSlots] = useState([0, 1, 2])
  const [mark, setMark] = useState(() => Math.floor(Math.random() * 3))
  const [phase, setPhase] = useState<'ready' | 'show' | 'shuffle' | 'pick' | 'result'>('ready')
  const [picked, setPicked] = useState<number | null>(null)

  const start = () => {
    setPicked(null)
    setMark(Math.floor(Math.random() * 3))
    setPhase('show')
  }

  useEffect(() => {
    if (phase === 'show') {
      const t = setTimeout(() => setPhase('shuffle'), 900)
      return () => clearTimeout(t)
    }
    if (phase !== 'shuffle') return
    let n = 0
    const swaps = 5 + Math.min(streak, 6)
    const id = setInterval(() => {
      setSlots((cur) => {
        const a = Math.floor(Math.random() * 3)
        const b = (a + 1 + Math.floor(Math.random() * 2)) % 3
        const next = [...cur]
        ;[next[a], next[b]] = [next[b], next[a]]
        return next
      })
      n += 1
      if (n >= swaps) {
        clearInterval(id)
        setTimeout(() => setPhase('pick'), 300)
      }
    }, 320)
    return () => clearInterval(id)
  }, [phase, streak])

  const choose = (book: number) => {
    if (phase !== 'pick') return
    setPicked(book)
    setPhase('result')
    if (book === mark) {
      const s2 = streak + 1
      setStreak(s2)
      if (s2 > best) setBest(s2)
      buzz(12)
    } else {
      setStreak(0)
    }
  }

  const show = phase === 'show' || phase === 'result'
  const text =
    phase === 'ready' ? '책갈피가 든 책을 기억하세요' : phase === 'show' ? '이 책이에요' : phase === 'shuffle' ? '섞는 중…' : phase === 'pick' ? '어느 책일까요?' : picked === mark ? `맞혔어요! ${streak}연속` : '아쉬워요, 다른 책이었어요'

  return (
    <Card title="책갈피 찾기" side={best ? `최고 ${best}연속` : undefined}>
      <div className={s.stage}>
        {[0, 1, 2].map((book) => (
          <button key={book} type="button" className={s.book} aria-label={`${book + 1}번 책`} style={{ left: `${5 + slots.indexOf(book) * 33}%`, background: BOOK_COLORS[book] }} onClick={() => choose(book)}>
            {show && book === mark ? '🔖' : ''}
          </button>
        ))}
      </div>
      <div className={s.msg}>{text}</div>
      {(phase === 'ready' || phase === 'result') && (
        <button type="button" className={s.btn} onClick={start}>
          {phase === 'ready' ? '시작' : '다시 하기'}
        </button>
      )}
    </Card>
  )
}
