import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { buzz, pick, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import s from './bubbles.module.css'

const BUBBLE_TEXT = ['ㅋㅋ', '뭔데', '?', '!', 'ㄷㄷ', '궁금', '…', '빨리', '언제', '알려줘', 'ㅠㅠ', '헐']
const ROUND_S = 20
const STREAK_GAP = 900 // 이 안에 또 터뜨리면 연속이 이어진다(ms)

interface Bubble {
  id: number
  x: number // 왼쪽 위치(%)
  text: string
  dur: number // 올라가는 데 걸리는 시간(초)
  sway: number // 좌우로 흔들리는 폭(px)
}
interface Pop {
  id: number
  x: number
  y: number
  label: string
}

/** 0에서 target까지 ms 동안 부드럽게 올라가는 숫자 */
function useCountUp(target: number, ms: number, run: boolean) {
  const [v, setV] = useState(target)
  useEffect(() => {
    if (!run) return setV(target)
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms)
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms, run])
  return v
}

/** 문자: 20초 동안 올라오는 말풍선 터뜨리기. 시간이 갈수록 빨라진다 */
export function Bubbles({ uid }: GameProps) {
  const [best, setBest] = useStored(k('msg', uid), 0)
  const [left, setLeft] = useState(0)
  const [round, setRound] = useState(0) // 판 번호. 0이면 아직 한 판도 안 했다
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [record, setRecord] = useState(false) // 방금 판이 최고 기록인지
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [pops, setPops] = useState<Pop[]>([])
  const scoreRef = useRef(0)
  const streakRef = useRef(0)
  const lastPop = useRef(0)
  const lastX = useRef(50)
  const stage = useRef<HTMLDivElement>(null)
  const playing = left > 0
  const shown = useCountUp(score, 700, !playing && round > 0)

  // 판이 도는 동안 말풍선을 띄우고 시간을 잰다.
  useEffect(() => {
    if (!playing) return
    const t0 = performance.now()
    let spawnTimer: ReturnType<typeof setTimeout>
    const spawn = () => {
      const p = Math.min(1, (performance.now() - t0) / (ROUND_S * 1000)) // 0→1 진행도
      // 바로 앞 말풍선과 겹치지 않게 자리를 고른다.
      let x = 4 + Math.random() * 72
      if (Math.abs(x - lastX.current) < 18) x = (x + 36) % 76 + 4
      lastX.current = x
      const b: Bubble = { id: nextId(), x, text: pick(BUBBLE_TEXT), dur: 2.7 - 1.2 * p + Math.random() * 0.5, sway: 4 + Math.random() * 8 }
      setBubbles((all) => [...all.slice(-16), b])
      spawnTimer = setTimeout(spawn, 640 - 330 * p + Math.random() * 120)
    }
    spawn()
    const tick = setInterval(() => {
      const rest = Math.max(0, Math.ceil(ROUND_S - (performance.now() - t0) / 1000))
      setLeft(rest)
    }, 200)
    return () => {
      clearTimeout(spawnTimer)
      clearInterval(tick)
    }
  }, [playing])

  // 판이 끝나면 화면을 비우고 기록을 남긴다.
  useEffect(() => {
    if (left !== 0 || round === 0) return
    setBubbles([])
    setStreak(0)
    const n = scoreRef.current
    if (n > 0 && n > best) {
      setBest(n)
      setRecord(true)
      buzz(30)
    }
    // best는 일부러 빼 둔다. 끝난 순간 한 번만 본다.
  }, [left, round])

  const start = () => {
    scoreRef.current = 0
    streakRef.current = 0
    setScore(0)
    setStreak(0)
    setRecord(false)
    setBubbles([])
    setPops([])
    setRound((r) => r + 1)
    setLeft(ROUND_S)
    buzz(10)
  }

  const pop = (e: PointerEvent<HTMLButtonElement>, b: Bubble) => {
    e.stopPropagation()
    const box = stage.current?.getBoundingClientRect()
    const r = e.currentTarget.getBoundingClientRect()
    const now = performance.now()
    const st = now - lastPop.current < STREAK_GAP ? streakRef.current + 1 : 1
    lastPop.current = now
    streakRef.current = st
    setStreak(st)
    scoreRef.current += 1
    setScore(scoreRef.current)
    setBubbles((all) => all.filter((x) => x.id !== b.id))
    if (box) {
      setPops((all) => [...all.slice(-8), { id: nextId(), x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, label: b.text }])
    }
    buzz(st >= 5 ? 12 : 6)
  }

  // 터뜨리지 못하고 위로 빠져나가면 연속이 끊긴다.
  const escape = (id: number) => {
    setBubbles((all) => all.filter((x) => x.id !== id))
    streakRef.current = 0
    setStreak(0)
  }

  const urgent = playing && left <= 5

  return (
    <Card title="말풍선 터뜨리기" side={best ? `최고 ${best}개` : undefined}>
      <div className={s.stage} ref={stage}>
        {playing && <div key={round} className={s.timer} style={{ animationDuration: `${ROUND_S}s` }} data-urgent={urgent || undefined} />}

        {!playing && round === 0 && (
          <div className={s.intro}>
            <span className={`${s.bubble} ${s.gray} ${s.static}`}>{ROUND_S}초 동안 몇 개 터뜨릴까요?</span>
            <span className={`${s.bubble} ${s.static} ${s.right}`}>
              해볼게요
              <Tail />
            </span>
          </div>
        )}

        {!playing && round > 0 && (
          <div className={s.result}>
            <div className={s.resultNum}>
              {shown}
              <small>개</small>
            </div>
            <div className={s.resultLabel}>{record ? '최고 기록이에요!' : score ? '터뜨렸어요' : '하나도 못 터뜨렸어요'}</div>
            {record && (
              <div className={s.confetti} aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} style={{ left: `${6 + i * 6.6}%`, animationDelay: `${(i % 5) * 0.06}s`, ['--r' as string]: `${(i * 47) % 360}deg` }} />
                ))}
              </div>
            )}
          </div>
        )}

        {playing && streak >= 3 && (
          <div key={streak} className={s.streak}>
            연속 <b>{streak}</b>
          </div>
        )}

        {bubbles.map((b) => (
          <div key={b.id} className={s.riser} style={{ left: `${b.x}%`, animationDuration: `${b.dur}s` }} onAnimationEnd={(e) => e.target === e.currentTarget && escape(b.id)}>
            <button type="button" className={s.bubble} style={{ ['--sway' as string]: `${b.sway}px` }} onPointerDown={(e) => pop(e, b)} aria-label={`말풍선 ${b.text}`}>
              {b.text}
              <Tail />
            </button>
          </div>
        ))}

        {pops.map((p) => (
          <div key={p.id} className={s.pop} style={{ left: p.x, top: p.y }}>
            <span className={s.flash} onAnimationEnd={() => setPops((all) => all.filter((x) => x.id !== p.id))} />
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} className={s.shard} style={{ ['--a' as string]: `${i * 51 + 10}deg` }} />
            ))}
            <span className={s.plus}>+1</span>
          </div>
        ))}
      </div>

      {/* 아래 줄 높이는 판 안팎이 같다. 버튼이 사라져도 화면이 들썩이지 않게 */}
      {playing ? (
        <div className={s.hud}>
          <span>
            <b key={score} className={s.hudNum}>
              {score}
            </b>
            개
          </span>
          <span className={urgent ? s.urgent : undefined}>{left}초</span>
        </div>
      ) : (
        <button type="button" className={s.start} onClick={start}>
          {round ? '다시 하기' : '시작'}
        </button>
      )}
    </Card>
  )
}

/** 보낸 말풍선 오른쪽 아래 꼬리 */
function Tail() {
  return (
    <svg className={s.tail} viewBox="0 0 12 16" aria-hidden="true">
      <path d="M4 0C4 7 6 12 12 16C6.5 16.4 2.2 14.6 0 12V0z" />
    </svg>
  )
}
