import { useEffect, useRef, useState, type ComponentType, type PointerEvent, type ReactNode } from 'react'
import { buzz, pick, today, useFlash, useOsc, useStored } from './shared.ts'
import { FORTUNES, JOKES } from './lines.ts'
import s from './games.module.css'

// 잠긴 편지를 기다리는 동안 하는 미니게임. 테마마다 하나씩, 잠김 화면의 버튼 바로 위에 들어간다.
// uid는 편지 링크별 해시라 기록이 편지마다 따로 쌓인다(운세만 하루 한 번, 편지와 상관없이).

export interface GameProps {
  uid: string
}

const k = (game: string, uid: string) => `tyl.g.${game}.${uid}`
const fmt = (n: number) => n.toLocaleString('ko-KR')

function Card({ title, side, children }: { title: string; side?: string; children: ReactNode }) {
  return (
    <div className={s.card}>
      <div className={s.head}>
        <span className={s.title}>{title}</span>
        {side && <span>{side}</span>}
      </div>
      {children}
    </div>
  )
}

let seq = 0

/** DM: 아무 데나 눌러 하트 보내기 */
function Hearts({ uid }: GameProps) {
  const [total, setTotal] = useStored(k('dm', uid), 0)
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([])
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const id = ++seq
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

const BUBBLE_TEXT = ['ㅋㅋ', '뭔데', '?', '!', 'ㄷㄷ', '궁금', '…', '빨리']
const ROUND_S = 20

/** 문자: 20초 동안 올라오는 말풍선 터뜨리기 */
function Bubbles({ uid }: GameProps) {
  const [best, setBest] = useStored(k('msg', uid), 0)
  const [left, setLeft] = useState(0)
  const [score, setScore] = useState(0)
  const [bubbles, setBubbles] = useState<{ id: number; x: number; text: string; dur: number }[]>([])
  const scoreRef = useRef(0)
  const playing = left > 0

  useEffect(() => {
    if (!playing) return
    const spawn = setInterval(() => {
      setBubbles((b) => [...b, { id: ++seq, x: 5 + Math.random() * 75, text: pick(BUBBLE_TEXT), dur: 1.6 + Math.random() * 1.4 }])
    }, 520)
    const tick = setInterval(() => setLeft((n) => n - 1), 1000)
    return () => {
      clearInterval(spawn)
      clearInterval(tick)
    }
  }, [playing])

  useEffect(() => {
    if (left === 0 && scoreRef.current > 0) {
      setBubbles([])
      if (scoreRef.current > best) setBest(scoreRef.current)
    }
  }, [left, best, setBest])

  const start = () => {
    scoreRef.current = 0
    setScore(0)
    setBubbles([])
    setLeft(ROUND_S)
  }
  const pop = (id: number) => {
    setBubbles((b) => b.filter((x) => x.id !== id))
    scoreRef.current += 1
    setScore(scoreRef.current)
    buzz(6)
  }

  return (
    <Card title="말풍선 터뜨리기" side={playing ? `${left}초 · ${score}개` : best ? `최고 ${best}개` : undefined}>
      <div className={s.stage}>
        {!playing && <span className={s.hint}>{score ? `${score}개 터뜨렸어요` : `${ROUND_S}초 동안 몇 개 터뜨릴까요`}</span>}
        {bubbles.map((b) => (
          <button
            key={b.id}
            type="button"
            className={s.bubble}
            style={{ left: `${b.x}%`, animationDuration: `${b.dur}s` }}
            onPointerDown={() => pop(b.id)}
            onAnimationEnd={() => setBubbles((all) => all.filter((x) => x.id !== b.id))}
          >
            {b.text}
          </button>
        ))}
      </div>
      {!playing && (
        <button type="button" className={s.btn} onClick={start}>
          {score ? '다시 하기' : '시작'}
        </button>
      )}
    </Card>
  )
}

const secret = () => 1 + Math.floor(Math.random() * 100)

/** 잠금화면: 1~100 사이 비밀번호 맞히기(업다운) */
function Guess({ uid }: GameProps) {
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

const QUEUE_START = 99_999

/** 대기열: 새로고침 연타로 내 순번 당기기 */
function Refresh({ uid }: GameProps) {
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

/** 플레이어: 움직이는 막대가 초록 구간에 올 때 누르기 */
function Rhythm({ uid }: GameProps) {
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

/** 포춘쿠키: 하루 한 번 오늘의 운세 */
function Fortune() {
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

const BOOK_COLORS = ['#f4a261', '#2a9d8f', '#e76f51']

/** 책 한 권: 섞이는 책 세 권 중 책갈피 든 책 찾기 */
function Shell({ uid }: GameProps) {
  const [best, setBest] = useStored(k('color', uid), 0)
  const [streak, setStreak] = useState(0)
  const [slots, setSlots] = useState([0, 1, 2])
  const [mark, setMark] = useState(() => Math.floor(Math.random() * 3))
  const [phase, setPhase] = useState<'ready' | 'show' | 'shuffle' | 'pick' | 'result'>('ready')
  const [picked, setPicked] = useState<number | null>(null)

  const start = () => {
    setPicked(null)
    setMark(Math.floor(Math.random() * 3))
    setPhase('show')
  }

  useEffect(() => {
    if (phase === 'show') {
      const t = setTimeout(() => setPhase('shuffle'), 900)
      return () => clearTimeout(t)
    }
    if (phase !== 'shuffle') return
    let n = 0
    const swaps = 5 + Math.min(streak, 6)
    const id = setInterval(() => {
      setSlots((cur) => {
        const a = Math.floor(Math.random() * 3)
        const b = (a + 1 + Math.floor(Math.random() * 2)) % 3
        const next = [...cur]
        ;[next[a], next[b]] = [next[b], next[a]]
        return next
      })
      n += 1
      if (n >= swaps) {
        clearInterval(id)
        setTimeout(() => setPhase('pick'), 300)
      }
    }, 320)
    return () => clearInterval(id)
  }, [phase, streak])

  const choose = (book: number) => {
    if (phase !== 'pick') return
    setPicked(book)
    setPhase('result')
    if (book === mark) {
      const s2 = streak + 1
      setStreak(s2)
      if (s2 > best) setBest(s2)
      buzz(12)
    } else {
      setStreak(0)
    }
  }

  const show = phase === 'show' || phase === 'result'
  const text =
    phase === 'ready' ? '책갈피가 든 책을 기억하세요' : phase === 'show' ? '이 책이에요' : phase === 'shuffle' ? '섞는 중…' : phase === 'pick' ? '어느 책일까요?' : picked === mark ? `맞혔어요! ${streak}연속` : '아쉬워요, 다른 책이었어요'

  return (
    <Card title="책갈피 찾기" side={best ? `최고 ${best}연속` : undefined}>
      <div className={s.stage}>
        {[0, 1, 2].map((book) => (
          <button key={book} type="button" className={s.book} aria-label={`${book + 1}번 책`} style={{ left: `${5 + slots.indexOf(book) * 33}%`, background: BOOK_COLORS[book] }} onClick={() => choose(book)}>
            {show && book === mark ? '🔖' : ''}
          </button>
        ))}
      </div>
      <div className={s.msg}>{text}</div>
      {(phase === 'ready' || phase === 'result') && (
        <button type="button" className={s.btn} onClick={start}>
          {phase === 'ready' ? '시작' : '다시 하기'}
        </button>
      )}
    </Card>
  )
}

/** 가려진 글: 검은 줄을 긁어 숨은 한 줄 보기 */
function Scratch({ uid }: GameProps) {
  const [n, setN] = useStored(k('redact', uid), 0)
  const [clear, setClear] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const down = useRef(false)
  const moves = useRef(0)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = c.clientWidth * dpr
    c.height = c.clientHeight * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#111111'
    ctx.fillRect(0, 0, c.width, c.height)
    setClear(false)
  }, [n])

  const scratch = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!down.current || clear) return
    const c = e.currentTarget
    const ctx = c.getContext('2d')
    if (!ctx) return
    const r = c.getBoundingClientRect()
    const dpr = c.width / r.width
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, 18 * dpr, 0, Math.PI * 2)
    ctx.fill()
    moves.current += 1
    if (moves.current % 10 === 0) {
      const data = ctx.getImageData(0, 0, c.width, c.height).data
      let gone = 0
      let all = 0
      for (let i = 3; i < data.length; i += 4 * 24) {
        all += 1
        if (data[i] === 0) gone += 1
      }
      if (gone / all > 0.55) {
        setClear(true)
        buzz(15)
      }
    }
  }

  return (
    <Card title="가려진 줄 긁기" side={n ? `${n}줄 봤어요` : undefined}>
      <div className={s.stage}>
        <div className={s.joke}>{JOKES[n % JOKES.length]}</div>
        <canvas
          ref={canvas}
          className={s.scratch}
          style={{ opacity: clear ? 0 : 1, transition: 'opacity .3s' }}
          onPointerDown={(e) => {
            down.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            scratch(e)
          }}
          onPointerMove={scratch}
          onPointerUp={() => (down.current = false)}
          onPointerCancel={() => (down.current = false)}
        />
        {!clear && n === 0 && <span className={s.hint} style={{ color: '#ffffff' }}>손가락으로 긁어 보세요</span>}
      </div>
      {clear && (
        <button type="button" className={s.btn} onClick={() => setN(n + 1)}>
          다음 줄
        </button>
      )}
    </Card>
  )
}

/** 항공 봉투: 꾹 눌러 힘을 모았다 놓으면 종이비행기가 날아간다 */
function Plane({ uid }: GameProps) {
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

const PLANT = ['🌰', '🌱', '🌿', '🪴', '🌷', '💐']
const PLANT_NAME = ['씨앗', '새싹', '잎', '줄기', '꽃봉오리', '꽃다발']

/** 좋은 하루: 하루 한 번 물 줘서 꽃 키우기 */
function Flower({ uid }: GameProps) {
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

/** 결재 공문: 움직이는 칸이 가운데 올 때 도장 찍기 */
function Stamp({ uid }: GameProps) {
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

/** 군대 보고서: 흔들리는 보고서를 수평에 맞춰 멈추기 */
function Angle({ uid }: GameProps) {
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

/** 테마 id → 그 테마의 미니게임 */
export const GAMES: Record<string, ComponentType<GameProps>> = {
  dm: Hearts,
  msg: Bubbles,
  lock: Guess,
  queue: Refresh,
  player: Rhythm,
  cookie: Fortune,
  color: Shell,
  redact: Scratch,
  air: Plane,
  greet: Flower,
  approval: Stamp,
  report: Angle,
}

export function WaitGame({ themeId, uid }: { themeId: string; uid: string }) {
  const Game = GAMES[themeId] ?? Hearts
  return <Game uid={uid} />
}
