import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { buzz, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import s from './bubbles.module.css'

// 받은 문자를 그대로 따라 치는 짧은 판. 이름은 넣지 않는다.
const PHRASES = [
  '오늘 뭐 해?', '점심 뭐 먹었어?', '편지 언제 열려?', '보고 싶다', '주말에 시간 돼?', '잘 자고 일어났어?',
  '밥은 챙겨 먹었지?', '지금 어디야?', '퇴근하고 뭐 해?', '오늘 날씨 좋다', '커피 한잔 할래?', '집에 잘 들어갔어?',
  '나 지금 출발해', '조금만 기다려 줘', '내일 같이 걷자', '그거 진짜 웃기다', '사진 보내 줄게', '벌써 금요일이네',
  '감기 조심해', '오늘도 고생했어', '맛있는 거 먹자', '전화해도 돼?', '생각나서 연락했어', '다음에 또 보자',
  '비 온대 우산 챙겨', '답장 늦어서 미안', '이번 주 바빠?', '영화 보러 갈래?', '꿈에 네가 나왔어', '벌써 보고 싶네',
  '좋은 하루 보내', '도착하면 연락해', '무슨 일 있어?', '궁금해 죽겠어', '선물 마음에 들어?', '오랜만이야 잘 지내?',
]
const ROUND = 5
const ARRIVE_MS = 420 // 다음 문자가 오기 전 입력 중 점이 보이는 시간

interface Best {
  bestMs: number
  bestCpm: number
}
type Phase = 'idle' | 'play' | 'done'

/** 비교용: 공백은 하나로, 끝의 문장부호는 빼고 본다(모바일에서 ?까지 치게 하지 않는다) */
const norm = (t: string) => t.replace(/\s+/g, ' ').trim().replace(/[?!.~…,]+$/, '').trim()

/** 판마다 글자 수가 비슷하도록 5문장을 고른다. 그래야 시간 기록끼리 비교가 된다 */
function makeRound(): string[] {
  let out: string[] = []
  for (let tries = 0; tries < 80; tries++) {
    const a = [...PHRASES]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    out = a.slice(0, ROUND)
    const n = out.reduce((sum, p) => sum + norm(p).length, 0)
    if (n >= 39 && n <= 41) break
  }
  return out
}

// 한글을 두벌식 자판 타수로 풀어 본다. 조합 중인 글자가 맞게 가는 중인지, 타/분이 얼마인지 셀 때 쓴다.
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ']
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const SPLIT: Record<string, string> = {
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
}
const isSyl = (ch: string) => ch >= '가' && ch <= '힣'

function keys(ch: string): string {
  if (isSyl(ch)) {
    const c = ch.charCodeAt(0) - 0xac00
    return CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28]
  }
  return SPLIT[ch] ?? ch
}

/** 치다 만 글자(예: "얻")가 목표 글자("어")와 다음 글자 첫소리("디"의 ㄷ)로 갈 수 있는지 */
function fits(typed: string, want: string | undefined, next: string | undefined): boolean {
  if (!want) return false
  const a = keys(typed)
  const b = keys(want) + (next && isSyl(next) ? keys(next)[0] : '')
  return a.length > 0 && b.startsWith(a)
}

/** 맞게 친 글자 수, 마지막 글자가 아직 조합 중인지, 틀린 글자가 있는지 */
function judge(value: string, target: string, composing: boolean) {
  let ok = 0
  while (ok < value.length && ok < target.length && value[ok] === target[ok]) ok++
  if (ok === value.length) return { ok, pending: false, bad: false }
  // 마지막 한 글자만 다르면 아직 치는 중일 수 있다. 조합 중이면 판단을 미룬다.
  if (ok === value.length - 1 && (composing || fits(value[ok], target[ok], target[ok + 1]))) return { ok, pending: true, bad: false }
  return { ok, pending: false, bad: true }
}

const strokes = (list: string[]) => list.reduce((n, p) => n + Array.from(norm(p)).reduce((m, ch) => m + keys(ch).length, 0), 0)
const sec = (ms: number) => (ms / 1000).toFixed(1)

function readBest(v: unknown): Best | null {
  // 예전 게임(말풍선 터뜨리기)은 숫자로 남아 있다. 그건 기록이 없는 것으로 본다.
  if (v && typeof v === 'object' && typeof (v as Best).bestMs === 'number' && (v as Best).bestMs > 0) return v as Best
  return null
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
      setV(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms, run])
  return v
}

const IDLE = { ok: 0, pending: false, bad: false }

/** 문자: 받은 말풍선 5개를 똑같이 빨리 치기 */
export function Bubbles({ uid }: GameProps) {
  const [stored, setStored] = useStored<unknown>(k('msg', uid), null)
  const best = readBest(stored)
  const [phase, setPhase] = useState<Phase>('idle')
  const [list, setList] = useState<string[]>([])
  const [step, setStep] = useState(0)
  const [arriving, setArriving] = useState(false)
  const [value, setValue] = useState('')
  const [composing, setComposing] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [sent, setSent] = useState<{ id: number; text: string } | null>(null)
  const [shaking, setShaking] = useState(false)
  const [result, setResult] = useState({ ms: 0, cpm: 0, record: false })
  const input = useRef<HTMLInputElement>(null)
  const spent = useRef(0) // 끝낸 문장들에 쓴 시간(ms)
  const shownAt = useRef(0) // 지금 문장이 도착한 시각
  const arriveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stray = useRef('') // 조합 중에 보내면 입력기가 마지막 글자를 한 번 더 넣는 일이 있다

  const playing = phase === 'play'
  const target = list[step] ?? ''
  const j = playing && !arriving ? judge(value, target, composing) : IDLE
  const shownMs = useCountUp(result.ms, 800, phase === 'done')

  useEffect(() => () => clearTimeout(arriveTimer.current), [])

  // 문장이 보이는 동안만 시간을 잰다(입력 중 점이 보이는 사이는 뺀다).
  useEffect(() => {
    if (!playing || arriving) return
    const id = setInterval(() => setElapsed(spent.current + performance.now() - shownAt.current), 100)
    return () => clearInterval(id)
  }, [playing, arriving])

  const arrive = () => {
    setArriving(true)
    clearTimeout(arriveTimer.current)
    arriveTimer.current = setTimeout(() => {
      shownAt.current = performance.now()
      setArriving(false)
    }, ARRIVE_MS)
  }

  const start = () => {
    spent.current = 0
    stray.current = ''
    // 키보드가 바로 올라오도록 입력칸을 먼저 살려 두고, 누른 그 순간에 포커스를 준다.
    flushSync(() => {
      setList(makeRound())
      setStep(0)
      setValue('')
      setElapsed(0)
      setSent(null)
      setComposing(false)
      setPhase('play')
    })
    input.current?.focus()
    arrive()
    buzz(10)
  }

  const send = (typed: string) => {
    spent.current += performance.now() - shownAt.current
    if (composing) stray.current = typed.slice(-1)
    setComposing(false)
    setValue('')
    setSent({ id: nextId(), text: target })
    setElapsed(spent.current)
    if (step + 1 < ROUND) {
      buzz(8)
      setStep(step + 1)
      arrive()
      return
    }
    // 마지막 문장: 기록을 내고 키보드를 내린다.
    const ms = Math.round(spent.current)
    const cpm = Math.round(strokes(list) / (ms / 60000))
    const record = !best || ms < best.bestMs
    if (record) setStored({ bestMs: ms, bestCpm: Math.max(cpm, best?.bestCpm ?? 0) })
    else if (cpm > best.bestCpm) setStored({ ...best, bestCpm: cpm })
    setResult({ ms, cpm, record })
    input.current?.blur()
    setPhase('done')
    buzz(record ? 30 : 12)
  }

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (!playing || arriving) return setValue('')
    let v = e.target.value
    if (stray.current) {
      if (v.startsWith(stray.current) && !target.startsWith(stray.current)) v = v.slice(stray.current.length)
      stray.current = ''
    }
    setValue(v)
    if (norm(v) === norm(target)) send(v)
  }

  // 보내기 버튼이나 키보드의 보내기: 똑같으면 보내고, 아니면 흔들기
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!playing || arriving) return
    if (norm(value) === norm(target)) send(value)
    else {
      setShaking(true)
      buzz(20)
    }
  }

  return (
    <Card title="말풍선 타자연습" side={best ? `최고 ${sec(best.bestMs)}초` : undefined}>
      <div className={s.stage}>
        {phase === 'idle' && (
          <div className={s.intro}>
            <span className={`${s.bubble} ${s.gray} ${s.in}`}>
              5문장 빨리 치기
              <GrayTail />
            </span>
            <span className={`${s.bubble} ${s.gray} ${s.in} ${s.late}`}>
              보이는 대로 똑같이 쳐 주세요
              <GrayTail />
            </span>
          </div>
        )}

        {playing && (
          <>
            <div className={s.top}>
              <span className={s.dots} role="img" aria-label={`${ROUND}문장 중 ${step + 1}번째`}>
                {Array.from({ length: ROUND }, (_, i) => (
                  <i key={i} data-state={i < step ? 'done' : i === step ? 'now' : undefined} />
                ))}
              </span>
              <span className={s.clock}>{sec(elapsed)}초</span>
            </div>
            <div className={s.chat}>
              {arriving ? (
                <span key={`t${step}`} className={`${s.bubble} ${s.gray} ${s.typing} ${s.in}`} role="img" aria-label="입력 중">
                  <i />
                  <i />
                  <i />
                  <GrayTail />
                </span>
              ) : (
                <span key={`p${step}`} className={`${s.bubble} ${s.gray} ${s.in}`} aria-label={target}>
                  {Array.from(target).map((ch, i) => {
                    let st: string | undefined
                    if (i < j.ok) st = 'ok'
                    else if (i === j.ok) st = j.bad ? 'bad' : j.pending ? 'now' : 'next'
                    return (
                      <span key={i} className={s.ch} data-st={st} aria-hidden="true">
                        {ch}
                      </span>
                    )
                  })}
                  <GrayTail />
                </span>
              )}
            </div>
          </>
        )}

        {sent && (
          <div key={sent.id} className={s.flyer} onAnimationEnd={(e) => e.target === e.currentTarget && setSent(null)}>
            <span className={`${s.bubble} ${s.blue}`}>
              {sent.text}
              <BlueTail />
            </span>
            <span className={s.read}>읽음</span>
          </div>
        )}

        {phase === 'done' && (
          <div className={s.result}>
            <div className={s.resultNum}>
              {sec(shownMs)}
              <small>초</small>
            </div>
            <div className={s.resultLabel}>
              <span>
                <b>{result.cpm}</b>타/분
              </span>
              {result.record ? <em>최고 기록이에요!</em> : best && <span>최고 {sec(best.bestMs)}초</span>}
            </div>
            {result.record && (
              <div className={s.confetti} aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} style={{ left: `${6 + i * 6.6}%`, animationDelay: `${(i % 5) * 0.06}s`, ['--r' as string]: `${(i * 47) % 360}deg` }} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 입력칸은 늘 자리를 지킨다. 시작 버튼은 그 위를 덮었다가 사라진다 */}
      <div className={s.composeWrap}>
        <form
          className={s.compose}
          onSubmit={onSubmit}
          data-bad={j.bad || undefined}
          data-shake={shaking || undefined}
          onAnimationEnd={(e) => e.target === e.currentTarget && setShaking(false)}
        >
          <input
            ref={input}
            className={s.field}
            type="text"
            value={value}
            onChange={onChange}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            disabled={!playing}
            placeholder={playing && !arriving ? '위 문자를 똑같이 쳐 주세요' : '문자 메시지'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            aria-label="따라 칠 문장"
          />
          <button
            type="submit"
            className={s.send}
            data-on={value ? true : undefined}
            disabled={!playing}
            onPointerDown={(e) => e.preventDefault()} // 눌러도 키보드가 내려가지 않게
            aria-label="보내기"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
            </svg>
          </button>
        </form>
        {!playing && (
          <button type="button" className={s.start} onClick={start}>
            {phase === 'done' ? '다시 하기' : '시작'}
          </button>
        )}
      </div>
    </Card>
  )
}

/** 보낸 말풍선 오른쪽 아래 꼬리 */
function BlueTail() {
  return (
    <svg className={`${s.tail} ${s.tailBlue}`} viewBox="0 0 12 16" aria-hidden="true">
      <path d="M4 0C4 7 6 12 12 16C6.5 16.4 2.2 14.6 0 12V0z" />
    </svg>
  )
}

/** 받은 말풍선 왼쪽 아래 꼬리 */
function GrayTail() {
  return (
    <svg className={`${s.tail} ${s.tailGray}`} viewBox="0 0 12 16" aria-hidden="true">
      <path d="M8 0C8 7 6 12 0 16C5.5 16.4 9.8 14.6 12 12V0z" />
    </svg>
  )
}
