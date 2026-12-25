import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { buzz, useStored } from './shared.ts'
import { JOKES } from './lines.ts'
import { Card, k, type GameProps } from './card.tsx'
import s from './games.module.css'

/** 가려진 글: 검은 줄을 긁어 숨은 한 줄 보기 */
export function Scratch({ uid }: GameProps) {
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
