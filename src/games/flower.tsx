import { useState } from 'react'
import { buzz, today, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

const PLANT = ['🌰', '🌱', '🌿', '🪴', '🌷', '💐']
const PLANT_NAME = ['씨앗', '새싹', '잎', '줄기', '꽃봉오리', '꽃다발']

/** 좋은 하루: 하루 한 번 물 줘서 꽃 키우기 */
export function Flower({ uid }: GameProps) {
  const [st, setSt] = useStored<{ stage: number; day: string }>(k('greet', uid), { stage: 0, day: '' })
  const [wiggle, setWiggle] = useState(0)
  const todayKey = today()
  const watered = st.day === todayKey
  const full = st.stage >= PLANT.length - 1
  const water = () => {
    setSt({ stage: Math.min(st.stage + 1, PLANT.length - 1), day: todayKey })
    setWiggle((w) => w + 1)
    buzz(15)
  }
  return (
    <Card title="꽃 키우기" side={PLANT_NAME[st.stage]}>
      <div className={s.stage} onPointerDown={() => setWiggle((w) => w + 1)}>
        <div className={s.plant}>
          <span key={wiggle} className={wiggle ? s.wiggle : undefined}>
            {PLANT[st.stage]}
          </span>
        </div>
      </div>
      <div className={s.msg}>{full ? '다 자랐어요. 편지가 열리는 날 같이 보세요' : watered ? '오늘은 물을 줬어요. 내일 또 와 주세요' : '하루에 한 번 물을 줄 수 있어요'}</div>
      {!full && (
        <button type="button" className={s.btn} onClick={water} disabled={watered}>
          물 주기
        </button>
      )}
    </Card>
  )
}
