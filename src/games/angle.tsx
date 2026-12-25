import { useState } from 'react'
import { buzz, useOsc, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

/** 군대 보고서: 흔들리는 보고서를 수평에 맞춰 멈추기 */
export function Angle({ uid }: GameProps) {
  const [best, setBest] = useStored<number | null>(k('report', uid), null)
  const [stopped, setStopped] = useState<number | null>(null)
  const v = useOsc(0.8, stopped === null)
  const deg = (v * 2 - 1) * 24
  const tap = () => {
    if (stopped !== null) return setStopped(null)
    const a = Math.round(Math.abs(deg) * 10) / 10
    setStopped(a)
    if (best === null || a < best) setBest(a)
    buzz(a < 1 ? 20 : 8)
  }
  const shown = stopped === null ? deg : Math.sign(deg) * stopped
  return (
    <Card title="보고서 각 잡기" side={best !== null ? `최고 ${best}°` : undefined}>
      <div className={s.stage}>
        <div className={s.level} />
        <div className={s.paper} style={{ transform: `rotate(${shown}deg)` }} />
      </div>
      <div className={s.msg}>{stopped === null ? '수평이 될 때 멈추세요' : stopped < 1 ? `${stopped}°, 각 잡혔습니다` : stopped < 4 ? `${stopped}°, 조금 삐뚤어요` : `${stopped}°, 다시 잡아 보세요`}</div>
      <button type="button" className={s.btn} onPointerDown={tap}>
        {stopped === null ? '멈춤' : '다시'}
      </button>
    </Card>
  )
}
