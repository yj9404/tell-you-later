import { useState } from 'react'
import { buzz, useStored } from './shared.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

const secret = () => 1 + Math.floor(Math.random() * 100)

/** 잠금화면: 1~100 사이 비밀번호 맞히기(업다운) */
export function Guess({ uid }: GameProps) {
  const [best, setBest] = useStored(k('lock', uid), 0)
  const [answer, setAnswer] = useState(secret)
  const [value, setValue] = useState('')
  const [tries, setTries] = useState(0)
  const [msg, setMsg] = useState('1부터 100 사이 숫자예요')
  const [done, setDone] = useState(false)

  const submit = () => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || n > 100) return setMsg('1부터 100 사이로 넣어 주세요')
    const t = tries + 1
    setTries(t)
    setValue('')
    buzz(8)
    if (n === answer) {
      setDone(true)
      setMsg(`${t}번 만에 풀었어요. 편지는 그래도 그날 열려요`)
      if (!best || t < best) setBest(t)
    } else {
      setMsg(n < answer ? `${n}보다 커요` : `${n}보다 작아요`)
    }
  }
  const again = () => {
    setAnswer(secret())
    setTries(0)
    setDone(false)
    setMsg('새 비밀번호를 걸었어요')
  }

  return (
    <Card title="비밀번호 맞히기" side={best ? `최고 ${best}번 만에` : tries ? `${tries}번째` : undefined}>
      <div className={s.msg}>{msg}</div>
      {done ? (
        <button type="button" className={s.btn} onClick={again}>
          다시 하기
        </button>
      ) : (
        <form
          className={s.row}
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input className={s.input} inputMode="numeric" pattern="[0-9]*" maxLength={3} value={value} placeholder="숫자" onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} aria-label="비밀번호 숫자" />
          <button type="submit" className={s.btn} disabled={!value}>
            확인
          </button>
        </form>
      )}
    </Card>
  )
}
