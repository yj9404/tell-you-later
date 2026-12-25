import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { buzz, today, useStored } from './shared.ts'
import { Card, k, nextId, type GameProps } from './card.tsx'
import g from './games.module.css'
import s from './flower.module.css'

// 좋은 하루: 하루 한 번 물을 줘서 꽃을 키운다. 씨앗 → 새싹 → 잎 → 줄기 → 꽃봉오리 → 꽃, 6단계.
// 화분은 160×120 좌표의 SVG로 그리고 무대 가운데 아래에 붙인다(좌표 1 = 1px).

const LAST = 5
const NAME = ['씨앗', '새싹', '잎', '줄기', '꽃봉오리', '활짝 핀 꽃']
const GREW = ['', '새싹이 돋았어요', '잎이 나왔어요', '줄기가 쑥 자랐어요', '꽃봉오리가 맺혔어요', '꽃이 활짝 피었어요']
const BASE_Y = 87
/** 단계별 줄기 끝 높이 */
const TOP = [BASE_Y, 70, 58, 46, 38, 38]
/** 단계별 잎: [붙는 높이, 방향(1 오른쪽 · -1 왼쪽), 각도, 크기] */
type Leaf = [number, 1 | -1, number, number]
const LEAVES: Leaf[][] = [
  [],
  [
    [71, -1, -28, 0.5],
    [71, 1, -28, 0.5],
  ],
  [
    [76, -1, -18, 0.78],
    [73, 1, -24, 0.78],
    [61, -1, -38, 0.48],
    [60, 1, -42, 0.48],
  ],
  [
    [80, -1, -14, 0.9],
    [76, 1, -20, 0.9],
    [66, -1, -28, 0.74],
    [63, 1, -32, 0.72],
    [50, -1, -50, 0.46],
    [49, 1, -54, 0.46],
  ],
  [
    [80, -1, -14, 0.95],
    [76, 1, -20, 0.95],
    [65, -1, -26, 0.8],
    [61, 1, -30, 0.78],
    [52, -1, -40, 0.56],
    [49, 1, -44, 0.54],
  ],
]
LEAVES[5] = LEAVES[4]

/** 물이 닿고 자라기 시작하는 때(ms) */
const GROW_AT = 1000
const SPARK_COLORS = ['#FF3B7F', '#FFD400', '#0A3FD6', '#1E8E3E', '#FFB7D2', '#E3001B']

interface Bit {
  id: number
  x: number
  y: number
  dx: number
  dy: number
  color: string
  kind: 'spark' | 'leaf'
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** 줄기: 살짝 S자로 휜 선 */
const stemPath = (top: number) => {
  const mid = (BASE_Y + top) / 2
  return `M80 ${BASE_Y} C77 ${mid + 6} 83 ${mid - 6} 80 ${top}`
}

function Plant({ stage, fresh }: { stage: number; fresh: boolean }) {
  const top = TOP[stage]
  // fresh면 방금 자란 그림이라 잎과 꽃잎이 차례로 펼쳐진다
  const pop = fresh ? s.pop : undefined
  const leafPop = fresh ? s.leafPop : undefined
  const stemIn = fresh ? s.stemIn : undefined
  return (
    <svg className={s.svg} viewBox="0 0 160 120" aria-hidden="true">
      {stage === 0 ? (
        // 씨앗: 흙 위에 콩 하나, 금이 살짝 갔다
        <g className={pop}>
          <ellipse cx="80" cy="84.5" rx="6" ry="4.2" fill="#9A6332" stroke="#4A2C12" strokeWidth="1.4" />
          <path d="M77 83.5 Q80 85.5 83 83" fill="none" stroke="#4A2C12" strokeWidth="1.1" strokeLinecap="round" />
          <ellipse cx="78" cy="83" rx="1.6" ry="0.9" fill="#C98E55" />
        </g>
      ) : (
        <>
          <path className={stemIn} d={stemPath(top)} pathLength={1} fill="none" stroke="#0F6B2B" strokeWidth="4.4" strokeLinecap="round" />
          <path className={stemIn} d={stemPath(top)} pathLength={1} fill="none" stroke="#2FA84F" strokeWidth="2" strokeLinecap="round" />
          {LEAVES[stage].map(([y, side, rot, size], i) => (
            <g key={i} transform={`translate(80 ${y}) scale(${side} 1) rotate(${rot}) scale(${size})`}>
              <g className={leafPop} style={{ animationDelay: `${140 + i * 70}ms` }}>
                <path d="M0 0 C7 -9 22 -10 30 -2 C21 5 7 6 0 0 Z" fill="#2FA84F" stroke="#0F6B2B" strokeWidth={1.6 / size} strokeLinejoin="round" />
                <path d="M2 -0.5 C10 -3 18 -3.5 25 -2" fill="none" stroke="#0F6B2B" strokeWidth={1 / size} strokeLinecap="round" opacity="0.7" />
                <path d="M6 -5 C10 -7 15 -7.5 19 -6.5" fill="none" stroke="#FFFFFF" strokeWidth={1.2 / size} strokeLinecap="round" opacity="0.45" />
              </g>
            </g>
          ))}
          {stage === 4 && (
            // 꽃봉오리
            <g className={pop} style={{ animationDelay: '420ms' }}>
              <path d="M80 19 C89 26 88 37 80 38 C72 37 71 26 80 19 Z" fill="#FF3B7F" stroke="#A3003F" strokeWidth="1.5" strokeLinejoin="round" />
              <path d="M80 22 C83 27 83 33 80 37" fill="none" stroke="#C4004F" strokeWidth="1.1" strokeLinecap="round" />
              <path d="M73 34 C76 36 78 38 80 39 C82 38 84 36 87 34 C85 39 82 41 80 41 C78 41 75 39 73 34 Z" fill="#2FA84F" stroke="#0F6B2B" strokeWidth="1.3" strokeLinejoin="round" />
            </g>
          )}
          {stage === 5 && (
            // 꽃: 바깥 꽃잎 6장, 안쪽 6장, 노란 수술
            <g>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <g key={`o${i}`} transform={`rotate(${i * 60} 80 30)`}>
                  <g className={pop} style={{ animationDelay: `${300 + i * 60}ms` }}>
                    <ellipse cx="80" cy="18.5" rx="7" ry="11" fill="#FF6FA5" stroke="#C4004F" strokeWidth="1.4" />
                  </g>
                </g>
              ))}
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <g key={`n${i}`} transform={`rotate(${i * 60 + 30} 80 30)`}>
                  <g className={pop} style={{ animationDelay: `${520 + i * 40}ms` }}>
                    <ellipse cx="80" cy="23" rx="4.2" ry="7" fill="#FF3B7F" stroke="#C4004F" strokeWidth="1.1" />
                  </g>
                </g>
              ))}
              <g className={fresh ? s.popC : undefined} style={{ animationDelay: '760ms' }}>
                <circle cx="80" cy="30" r="5.6" fill="#FFD400" stroke="#B97A00" strokeWidth="1.3" />
                <circle cx="78" cy="29" r="0.9" fill="#B97A00" />
                <circle cx="81.6" cy="28.4" r="0.8" fill="#B97A00" />
                <circle cx="80.6" cy="31.8" r="0.9" fill="#B97A00" />
              </g>
            </g>
          )}
        </>
      )}
    </svg>
  )
}

/** 화분 앞면. 줄기 아랫부분을 가린다 */
function PotFront() {
  return (
    <svg className={s.svg} viewBox="0 0 160 120" aria-hidden="true">
      <path d="M57 96 L103 96 L98.5 118 Q98 119.5 96 119.5 L64 119.5 Q62 119.5 61.5 118 Z" fill="#E4572E" stroke="#7A2A12" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M63 101 L66 116" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="52" y="88" width="56" height="10" rx="3" fill="#F06A3F" stroke="#7A2A12" strokeWidth="1.6" />
      <path d="M57 91.5 L70 91.5" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/** 물뿌리개. 몸통 가운데(28, 21)를 축으로 기운다 */
function Can() {
  return (
    <svg viewBox="0 0 48 34" width="48" height="34" aria-hidden="true">
      <path d="M30 10 C38 1 47 8 41 18" fill="none" stroke="#062A93" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 21 L3 9" stroke="#0A3FD6" strokeWidth="4.2" strokeLinecap="round" />
      <ellipse cx="3" cy="8.5" rx="3.4" ry="2.1" transform="rotate(-40 3 8.5)" fill="#58B8FF" stroke="#062A93" strokeWidth="1.2" />
      <rect x="15" y="10" width="26" height="22" rx="5" fill="#0A3FD6" stroke="#062A93" strokeWidth="1.6" />
      <rect x="19" y="14" width="5" height="12" rx="2.5" fill="#FFFFFF" opacity="0.35" />
    </svg>
  )
}

const WIGGLE: Keyframe[] = [
  { transform: 'rotate(0deg)' },
  { transform: 'rotate(-7deg)' },
  { transform: 'rotate(5deg)' },
  { transform: 'rotate(-3deg)' },
  { transform: 'rotate(1.2deg)' },
  { transform: 'rotate(0deg)' },
]

/** 좋은 하루: 하루 한 번 물 줘서 꽃 키우기 */
export function Flower({ uid }: GameProps) {
  const [st, setSt] = useStored<{ stage: number; day: string }>(k('greet', uid), { stage: 0, day: '' })
  const stage = Math.min(Math.max(0, Math.floor(Number(st.stage) || 0)), LAST)
  const todayKey = today()
  const watered = st.day === todayKey
  const full = stage >= LAST

  // 물 주는 동안에는 이전 단계(hold)를 보여 주다가 물이 닿으면 자란다. 기록은 누르자마자 남긴다.
  const [hold, setHold] = useState<number | null>(null)
  const [pour, setPour] = useState(0)
  const [grown, setGrown] = useState(0)
  const [bits, setBits] = useState<Bit[]>([])
  const [line, setLine] = useState('')
  const wig = useRef<HTMLDivElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms))
  }

  const shown = hold ?? stage
  const pouring = hold !== null

  const burst = (y: number, n: number, kind: Bit['kind']) => {
    if (reducedMotion()) return
    const made: Bit[] = Array.from({ length: n }, (_, i) => {
      const a = kind === 'spark' ? (i / n) * Math.PI * 2 + Math.random() * 0.5 : -Math.PI / 2 + (Math.random() - 0.5) * 1.8
      const d = kind === 'spark' ? 24 + Math.random() * 18 : 20 + Math.random() * 16
      return {
        id: nextId(),
        x: (Math.random() - 0.5) * 10,
        y,
        dx: Math.cos(a) * d,
        dy: Math.sin(a) * d,
        color: kind === 'spark' ? SPARK_COLORS[i % SPARK_COLORS.length] : '#2FA84F',
        kind,
      }
    })
    setBits((b) => [...b, ...made])
    const ids = new Set(made.map((m) => m.id))
    later(950, () => setBits((b) => b.filter((x) => !ids.has(x.id))))
  }

  const water = () => {
    if (watered || full || hold !== null) return
    const next = stage + 1
    setHold(stage)
    setSt({ stage: next, day: todayKey })
    setPour((p) => p + 1)
    setLine('쪼르륵, 물을 주고 있어요')
    buzz(8)
    later(GROW_AT, () => {
      setHold(null)
      setGrown((n) => n + 1)
      setLine(GREW[next])
      burst(TOP[next] - (next >= 4 ? 10 : 0), next === LAST ? 14 : 8, 'spark')
      buzz(next === LAST ? 30 : 18)
    })
    later(1600, () => setPour(0))
    later(3600, () => setLine(''))
  }

  // 화분을 톡 치면 흔들리고 잎이 하나 둘 날린다
  const tap = () => {
    if (hold !== null) return
    if (!reducedMotion()) wig.current?.animate(WIGGLE, { duration: 620, easing: 'ease-out' })
    burst(Math.max(TOP[shown], 30), shown === 0 ? 2 : 3, shown >= LAST ? 'spark' : 'leaf')
    buzz(5)
  }

  const msg =
    line ||
    (full
      ? '다 자랐어요. 편지 열리는 날 같이 봐요'
      : watered
        ? '오늘은 물을 줬어요. 내일 또 와 주세요'
        : stage === 0
          ? '씨앗에 물을 주면 싹이 나요'
          : '하루에 한 번 물을 줄 수 있어요')
  const wet = watered || pouring

  return (
    <Card title="꽃 키우기" side={`${NAME[shown]} ${shown + 1}/6`}>
      <div className={s.stage} onPointerDown={tap}>
        <div className={s.sun} />
        <div className={s.dots} aria-hidden="true">
          {NAME.map((_, i) => (
            <span key={i} className={`${s.dot} ${i <= shown ? s.dotOn : ''}`} />
          ))}
        </div>
        {watered && !pouring && (
          <span className={s.done}>
            <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
              <path d="M2 6.5 L5 9 L10 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {full ? '다 자랐어요' : '오늘 물 줌'}
          </span>
        )}

        <div className={s.pot}>
          {/* 흙. 물을 준 날은 젖어서 어둡다 */}
          <svg className={s.svg} viewBox="0 0 160 120" aria-hidden="true">
            <ellipse cx="80" cy="119" rx="34" ry="3" fill="#000000" opacity="0.12" />
            <ellipse cx="80" cy="88" rx="25" ry="5" className={s.soil} fill={wet ? '#3A2414' : '#6B4426'} />
            <ellipse cx="73" cy="86.4" rx="6" ry="1.1" fill="#FFFFFF" className={s.soil} opacity={wet ? 0.22 : 0} />
          </svg>
          <div ref={wig} className={s.layer}>
            <div className={`${s.layer} ${s.sway}`}>
              <div key={grown} className={`${s.layer} ${grown ? s.grow : ''}`}>
                <Plant stage={shown} fresh={grown > 0} />
              </div>
            </div>
          </div>
          <PotFront />
          {shown === LAST && (
            <>
              <i className={s.twinkle} style={{ left: 52, top: 12 }} />
              <i className={s.twinkle} style={{ left: 104, top: 22, animationDelay: '0.7s' }} />
              <i className={s.twinkle} style={{ left: 60, top: 46, animationDelay: '1.3s' }} />
            </>
          )}
        </div>

        {pour > 0 && (
          <div key={pour} className={s.pour} aria-hidden="true">
            <div className={s.can}>
              <Can />
            </div>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} className={s.drop} style={{ '--dx': `${-3 - (i % 3) * 3}px`, animationDelay: `${430 + i * 85}ms` } as CSSProperties} />
            ))}
            <i className={s.splash} />
          </div>
        )}

        {bits.map((b) => (
          <i
            key={b.id}
            className={b.kind === 'spark' ? s.spark : s.leafBit}
            style={{ left: `calc(50% + ${b.x}px)`, top: b.y, background: b.color, '--dx': `${b.dx}px`, '--dy': `${b.dy}px` } as CSSProperties}
          />
        ))}
      </div>
      <div className={s.foot}>
        <div className={s.msg} aria-live="polite">
          {msg}
        </div>
        {!full && (
          <button type="button" className={`${g.btn} ${s.action} ${!watered && !pouring ? s.ready : ''}`} onClick={water} disabled={watered || pouring}>
            {watered && !pouring ? '내일 또 만나요' : '물 주기'}
          </button>
        )}
      </div>
    </Card>
  )
}
