import { useState, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, fmt, k, nextId, type GameProps } from './card.tsx'
import s from './games.module.css'

/** DM: 아무 데나 눌러 하트 보내기 */
export function Hearts({ uid }: GameProps) {
  const [total, setTotal] = useStored(k('dm', uid), 0)
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([])
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const id = nextId()
    setHearts((h) => [...h.slice(-14), { id, x: e.clientX - r.left, y: e.clientY - r.top }])
    setTotal(total + 1)
    buzz(8)
  }
  return (
    <Card title="하트 보내기" side={total ? `♥ ${fmt(total)}` : undefined}>
      <div className={s.stage} onPointerDown={onDown}>
        {!total && <span className={s.hint}>아무 데나 눌러 보세요</span>}
        {hearts.map((h) => (
          <span key={h.id} className={s.heart} style={{ left: h.x, top: h.y }} onAnimationEnd={() => setHearts((all) => all.filter((x) => x.id !== h.id))}>
            ♥
          </span>
        ))}
      </div>
    </Card>
  )
}
