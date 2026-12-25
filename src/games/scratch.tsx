import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { JOKES } from './lines.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './scratch.module.css'

// 가려진 글: 비공개 문서의 검은 줄을 손가락으로 긁어 숨은 한 줄을 본다.

/** 검은 막대 자리(무대 안 px). 글도 이 자리에 놓인다 */
const BAR = { x: 12, top: 32, bottom: 10 }
const BRUSH = 26 // 긁는 굵기(px)
const DONE = 0.58 // 이만큼 걷히면 나머지는 저절로 걷힌다

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** 마커로 여러 번 칠한 듯한 검은 막대를 그린다. 막대 밖은 비워 둔다 */
function paint(c: HTMLCanvasElement) {
  const w = c.clientWidth
  const h = c.clientHeight
  const dpr = window.devicePixelRatio || 1
  c.width = Math.round(w * dpr)
  c.height = Math.round(h * dpr)
  const ctx = c.getContext('2d')
  if (!ctx || !w || !h) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  const x0 = BAR.x
  const x1 = w - BAR.x
  const y0 = BAR.top
  const y1 = h - BAR.bottom
  // 바탕을 한 번 깔고
  ctx.fillStyle = '#151515'
  ctx.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4)
  // 가로로 그은 마커 자국. 끝이 조금씩 들쭉날쭉하다
  ctx.lineCap = 'round'
  for (let y = y0 + 5; y < y1 - 3; y += 7) {
    const shade = 14 + Math.floor(Math.random() * 12)
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`
    ctx.lineWidth = 10 + Math.random() * 3
    ctx.beginPath()
    ctx.moveTo(x0 + 4 + Math.random() * 4, y + (Math.random() - 0.5) * 1.5)
    ctx.lineTo(x1 - 4 - Math.random() * 4, y + (Math.random() - 0.5) * 2)
    ctx.stroke()
  }
  // 마커 결(희미한 밝은 줄)과 잉크 얼룩
  for (let i = 0; i < 26; i++) {
    const y = y0 + 3 + Math.random() * (y1 - y0 - 6)
    const sx = x0 + Math.random() * (x1 - x0) * 0.6
    ctx.strokeStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.035})`
    ctx.lineWidth = 0.8 + Math.random()
    ctx.beginPath()
    ctx.moveTo(sx, y)
    ctx.lineTo(sx + 30 + Math.random() * (x1 - sx - 30), y + (Math.random() - 0.5))
    ctx.stroke()
  }
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`
    ctx.fillRect(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), 1, 1)
  }
}

/** 막대 자리에서 걷힌 비율(0~1) */
function cleared(c: HTMLCanvasElement): number {
  const ctx = c.getContext('2d')
  if (!ctx) return 0
  const dpr = c.width / (c.clientWidth || 1)
  const x = Math.round((BAR.x + 6) * dpr)
  const y = Math.round((BAR.top + 6) * dpr)
  const w = Math.round(c.width - x * 2)
  const h = Math.round(c.height - y - (BAR.bottom + 6) * dpr)
  if (w <= 0 || h <= 0) return 0
  const data = ctx.getImageData(x, y, w, h).data
  let gone = 0
  let all = 0
  for (let i = 3; i < data.length; i += 4 * 9) {
    all += 1
    if (data[i] < 40) gone += 1
  }
  return all ? gone / all : 0
}

export function Scratch({ uid }: GameProps) {
  const [n, setN] = useStored(k('redact', uid), 0)
  const [progress, setProgress] = useState(0)
  const [clear, setClear] = useState(false)
  const [touched, setTouched] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const flakes = useRef<HTMLDivElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const lastCheck = useRef(0)
  const lastFlake = useRef(0)
  const done = useRef(false)

  // 줄이 바뀌면 막대를 새로 칠한다(새 글이 비치지 않게 그리기 전에). 화면 폭이 바뀌어도 다시 칠한다.
  useLayoutEffect(() => {
    const c = canvas.current
    if (!c) return
    done.current = false
    setClear(false)
    setProgress(0)
    paint(c)
    let width = c.clientWidth
    const ro = new ResizeObserver(() => {
      if (Math.abs(c.clientWidth - width) < 2 || done.current) return
      width = c.clientWidth
      paint(c)
      setProgress(0)
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [n])

  const finish = () => {
    done.current = true
    setClear(true)
    setProgress(1)
    buzz(25)
    if (!reduced()) {
      stage.current?.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(2px) scale(0.99)' }, { transform: 'translateY(0)' }], { duration: 180, delay: 260, easing: 'ease-out' })
    }
  }

  /** 떨어지는 잉크 부스러기. 리렌더 없이 DOM에 바로 붙였다 뗀다 */
  const flake = (x: number, y: number) => {
    const box = flakes.current
    const now = performance.now()
    if (!box || reduced() || now - lastFlake.current < 45) return
    lastFlake.current = now
    const el = document.createElement('span')
    el.className = s.flake
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 30}px`)
    el.style.setProperty('--r', `${(Math.random() - 0.5) * 400}deg`)
    const size = 2 + Math.random() * 3
    el.style.width = `${size}px`
    el.style.height = `${size * (0.6 + Math.random() * 0.6)}px`
    el.addEventListener('animationend', () => el.remove())
    box.appendChild(el)
  }

  const scrape = (e: PointerEvent<HTMLCanvasElement>) => {
    if (done.current || !last.current) return
    const c = e.currentTarget
    const ctx = c.getContext('2d')
    if (!ctx) return
    const r = c.getBoundingClientRect()
    // 빠르게 그어도 끊기지 않게 사이 점까지 받아 선으로 잇는다
    const points = e.nativeEvent.getCoalescedEvents?.() ?? []
    const list = points.length ? points : [e.nativeEvent]
    ctx.globalCompositeOperation = 'destination-out'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = BRUSH
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    for (const p of list) {
      const x = p.clientX - r.left
      const y = p.clientY - r.top
      ctx.lineTo(x, y)
      last.current = { x, y }
    }
    ctx.stroke()
    flake(last.current.x, last.current.y)
    const now = performance.now()
    if (now - lastCheck.current > 90) {
      lastCheck.current = now
      const ratio = cleared(c)
      setProgress(ratio)
      if (ratio >= DONE) finish()
    }
  }

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (done.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    // 점 하나도 긁히게 같은 자리에서 시작한다
    last.current = { x: x - 0.1, y }
    setTouched(true)
    buzz(5)
    scrape(e)
  }

  const up = () => {
    last.current = null
    const c = canvas.current
    if (c && !done.current) {
      const ratio = cleared(c)
      setProgress(ratio)
      if (ratio >= DONE) finish()
    }
  }

  const pct = Math.min(100, Math.round((progress / DONE) * 100))

  return (
    <Card title="가려진 줄 긁기" side={n ? `${n}줄 봤어요` : undefined}>
      <div ref={stage} className={`${s.stage} ${clear ? s.clear : ''}`}>
        <div className={s.meta} aria-hidden="true">
          <span>비공개 문서</span>
          <span>No. {String(n + 1).padStart(4, '0')}</span>
        </div>
        <p className={s.line} style={{ top: BAR.top, bottom: BAR.bottom, left: BAR.x, right: BAR.x }} aria-hidden={!clear}>
          {JOKES[n % JOKES.length]}
        </p>
        <canvas ref={canvas} className={s.canvas} onPointerDown={down} onPointerMove={scrape} onPointerUp={up} onPointerCancel={up} aria-label="검은 줄. 손가락으로 긁으면 숨은 글이 보여요" role="img" />
        <div ref={flakes} className={s.flakes} aria-hidden="true" />
        {!touched && n === 0 && (
          <span className={s.hint} style={{ top: BAR.top, bottom: BAR.bottom }} aria-hidden="true">
            <span className={s.swipe} />
            손가락으로 긁어 보세요
          </span>
        )}
        {clear && (
          <span className={s.stamp} aria-hidden="true">
            기밀 해제
          </span>
        )}
      </div>
      <div className={s.foot}>
        <div className={s.meter} aria-hidden="true">
          <span className={s.meterLabel}>{clear ? '해제 완료' : `해제 ${pct}%`}</span>
          <span className={s.track}>
            <span className={s.fill} style={{ transform: `scaleX(${pct / 100})` }} />
          </span>
        </div>
        <button type="button" className={`${s.btn} ${clear ? s.ready : ''}`} disabled={!clear} onClick={() => setN(n + 1)}>
          다음 줄
        </button>
      </div>
    </Card>
  )
}
