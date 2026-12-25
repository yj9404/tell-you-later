import { buzz, useFlash, useStored } from './shared.ts'
import { Card, fmt, k, type GameProps } from './card.tsx'
import s from './games.module.css'

const QUEUE_START = 99_999

/** 대기열: 새로고침 연타로 내 순번 당기기 */
export function Refresh({ uid }: GameProps) {
  const [pos, setPos] = useStored(k('queue', uid), QUEUE_START)
  const [msg, flash] = useFlash()
  const tap = () => {
    buzz(8)
    if (pos <= 1) return flash('1번이에요. 그래도 시간이 돼야 들어가요')
    if (Math.random() < 0.06) {
      setPos(pos + 500)
      return flash('서버가 붐벼서 500명 밀렸어요')
    }
    const next = Math.max(1, pos - (30 + Math.floor(Math.random() * 400)))
    setPos(next)
    if (next === 1) flash('맨 앞이에요!')
  }
  return (
    <Card title="새로고침해서 순번 당기기" side="내 순번">
      <div className={s.big}>{fmt(pos)}번</div>
      <div className={s.msg}>{msg}</div>
      <div className={s.row}>
        <button type="button" className={s.btn} onClick={tap}>
          새로고침
        </button>
        {pos <= 1 && (
          <button type="button" className={s.btn} onClick={() => setPos(QUEUE_START)}>
            다시 줄 서기
          </button>
        )}
      </div>
    </Card>
  )
}
