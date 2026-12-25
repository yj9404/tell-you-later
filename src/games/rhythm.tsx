import { useState } from 'react'
import { buzz, useFlash, useOsc, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

/** 플레이어: 움직이는 막대가 초록 구간에 올 때 누르기 */
export function Rhythm({ uid }: GameProps) {
  const [best, setBest] = useStored(k('player', uid), 0)
  const [combo, setCombo] = useState(0)
  const [msg, flash] = useFlash(900)
  const x = useOsc(0.9 + Math.min(combo, 15) * 0.12)
  const tap = () => {
    const off = Math.abs(x - 0.5)
    if (off < 0.04) {
      const c = combo + 1
      setCombo(c)
      if (c > best) setBest(c)
      flash(`Perfect! ${c}콤보`)
      buzz(12)
    } else if (off < 0.1) {
      const c = combo + 1
      setCombo(c)
      if (c > best) setBest(c)
      flash(`Good ${c}콤보`)
      buzz(6)
    } else {
      setCombo(0)
      flash('Miss')
    }
  }
  return (
    <Card title="박자 맞추기" side={best ? `최고 ${best}콤보` : undefined}>
      <div className={s.bar}>
        <div className={s.zone} style={{ left: '40%', width: '20%' }} />
        <div className={s.cursor} style={{ left: `${x * 100}%` }} />
      </div>
      <div className={s.msg}>{msg || (combo ? `${combo}콤보` : '막대가 초록 칸에 올 때 누르세요')}</div>
      <button type="button" className={s.btn} onPointerDown={tap}>
        탭
      </button>
    </Card>
  )
}
