import { useState } from 'react'
import { buzz, useOsc, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

/** 항공 봉투: 꾹 눌러 힘을 모았다 놓으면 종이비행기가 날아간다 */
export function Plane({ uid }: GameProps) {
  const [best, setBest] = useStored(k('air', uid), 0)
  const [holding, setHolding] = useState(false)
  const [dist, setDist] = useState<number | null>(null)
  const power = useOsc(0.8, holding)
  const MAX = 300
  const release = () => {
    if (!holding) return
    setHolding(false)
    // 80~90% 근처에서 놓을 때 가장 멀리 간다. 끝까지 채우면 실속한다.
    const quality = Math.max(0, 1 - Math.abs(power - 0.85) * 1.8)
    const d = Math.round(quality * MAX * (0.9 + Math.random() * 0.1))
    setDist(d)
    if (d > best) setBest(d)
    buzz(12)
  }
  const left = dist === null || holding ? 4 : 4 + (dist / MAX) * 80
  return (
    <Card title="종이비행기 날리기" side={best ? `최고 ${best}m` : undefined}>
      <div className={s.stage}>
        <span className={s.plane} style={{ left: `${left}%`, transition: holding || dist === null ? 'none' : undefined }}>
          ✈️
        </span>
        <div className={s.ground} />
        {[100, 200, 300].map((m) => (
          <span key={m} className={s.mark} style={{ left: `${4 + (m / MAX) * 80}%` }}>
            {m}m
          </span>
        ))}
      </div>
      <div className={s.bar}>
        <div className={s.zone} style={{ left: '78%', width: '14%' }} />
        <div className={s.cursor} style={{ left: `${(holding ? power : 0) * 100}%` }} />
      </div>
      <div className={s.msg}>{holding ? '초록 칸에서 손을 떼세요' : dist === null ? '버튼을 꾹 눌러 힘을 모으세요' : `${dist}m 날아갔어요`}</div>
      <button
        type="button"
        className={s.btn}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDist(null)
          setHolding(true)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        {holding ? '힘 모으는 중…' : '꾹 누르기'}
      </button>
    </Card>
  )
}
