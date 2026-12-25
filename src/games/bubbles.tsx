import { useEffect, useRef, useState } from 'react'
import { buzz, pick, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import s from './games.module.css'

const BUBBLE_TEXT = ['ㅋㅋ', '뭔데', '?', '!', 'ㄷㄷ', '궁금', '…', '빨리']
const ROUND_S = 20

/** 문자: 20초 동안 올라오는 말풍선 터뜨리기 */
export function Bubbles({ uid }: GameProps) {
  const [best, setBest] = useStored(k('msg', uid), 0)
  const [left, setLeft] = useState(0)
  const [score, setScore] = useState(0)
  const [bubbles, setBubbles] = useState<{ id: number; x: number; text: string; dur: number }[]>([])
  const scoreRef = useRef(0)
  const playing = left > 0

  useEffect(() => {
    if (!playing) return
    const spawn = setInterval(() => {
      setBubbles((b) => [...b, { id: nextId(), x: 5 + Math.random() * 75, text: pick(BUBBLE_TEXT), dur: 1.6 + Math.random() * 1.4 }])
    }, 520)
    const tick = setInterval(() => setLeft((n) => n - 1), 1000)
    return () => {
      clearInterval(spawn)
      clearInterval(tick)
    }
  }, [playing])

  useEffect(() => {
    if (left === 0 && scoreRef.current > 0) {
      setBubbles([])
      if (scoreRef.current > best) setBest(scoreRef.current)
    }
  }, [left, best, setBest])

  const start = () => {
    scoreRef.current = 0
    setScore(0)
    setBubbles([])
    setLeft(ROUND_S)
  }
  const pop = (id: number) => {
    setBubbles((b) => b.filter((x) => x.id !== id))
    scoreRef.current += 1
    setScore(scoreRef.current)
    buzz(6)
  }

  return (
    <Card title="말풍선 터뜨리기" side={playing ? `${left}초 · ${score}개` : best ? `최고 ${best}개` : undefined}>
      <div className={s.stage}>
        {!playing && <span className={s.hint}>{score ? `${score}개 터뜨렸어요` : `${ROUND_S}초 동안 몇 개 터뜨릴까요`}</span>}
        {bubbles.map((b) => (
          <button
            key={b.id}
            type="button"
            className={s.bubble}
            style={{ left: `${b.x}%`, animationDuration: `${b.dur}s` }}
            onPointerDown={() => pop(b.id)}
            onAnimationEnd={() => setBubbles((all) => all.filter((x) => x.id !== b.id))}
          >
            {b.text}
          </button>
        ))}
      </div>
      {!playing && (
        <button type="button" className={s.btn} onClick={start}>
          {score ? '다시 하기' : '시작'}
        </button>
      )}
    </Card>
  )
}
