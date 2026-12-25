import { useState } from 'react'
import { buzz, useOsc, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

/** 결재 공문: 움직이는 칸이 가운데 올 때 도장 찍기 */
export function Stamp({ uid }: GameProps) {
  const [best, setBest] = useStored(k('approval', uid), 0)
  const [result, setResult] = useState<number | null>(null)
  const x = useOsc(0.7, result === null)
  const stamp = () => {
    if (result !== null) return setResult(null)
    const acc = Math.round((1 - Math.abs(x - 0.5) * 2) * 100)
    setResult(acc)
    if (acc > best) setBest(acc)
    buzz(acc >= 95 ? 20 : 8)
  }
  const ok = result !== null && result >= 80
  return (
    <Card title="도장 찍기" side={best ? `최고 ${best}%` : undefined}>
      <div className={s.stage}>
        <div className={s.centerLine} />
        <div className={s.target} style={{ left: `${10 + x * 80}%` }} />
        {result !== null && <div className={s.stamp}>{ok ? '승인' : '반려'}</div>}
      </div>
      <div className={s.msg}>{result === null ? '빨간 칸이 가운데 올 때 찍으세요' : `정확도 ${result}%${result >= 98 ? ', 완벽해요' : ok ? '' : ', 다시 올려 주세요'}`}</div>
      <button type="button" className={s.btn} onPointerDown={stamp}>
        {result === null ? '쾅' : '다음 공문'}
      </button>
    </Card>
  )
}
