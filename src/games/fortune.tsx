import { useState } from 'react'
import { buzz, today, useStored } from './shared.ts'
import { FORTUNES } from './lines.ts'
import { Card } from './card.tsx'
import s from './games.module.css'

/** 포춘쿠키: 하루 한 번 오늘의 운세 */
export function Fortune() {
  const [got, setGot] = useStored<{ day: string; i: number } | null>('tyl.g.fortune', null)
  const [cracking, setCracking] = useState(false)
  const todayKey = today()
  const has = got?.day === todayKey
  const draw = () => {
    setCracking(true)
    buzz(15)
    setTimeout(() => {
      setGot({ day: todayKey, i: Math.floor(Math.random() * FORTUNES.length) })
      setCracking(false)
    }, 500)
  }
  return (
    <Card title="오늘의 운세" side={has ? '내일 또 뽑을 수 있어요' : undefined}>
      {has ? (
        <div className={s.msg}>{FORTUNES[got.i % FORTUNES.length]}</div>
      ) : (
        <button type="button" className={s.btn} onClick={draw} disabled={cracking}>
          {cracking ? '쿠키 깨는 중…' : '쿠키 깨고 운세 보기'}
        </button>
      )}
    </Card>
  )
}
