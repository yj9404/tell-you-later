import { useCallback, useEffect, useRef, useState } from 'react'

// 미니게임 공통 도구. 기록은 이 기기의 localStorage에만 둔다(서버로 가지 않는다).

export function useStored<T>(key: string, init: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? init : (JSON.parse(raw) as T)
    } catch {
      return init
    }
  })
  const set = useCallback(
    (next: T) => {
      setValue(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // 저장이 안 돼도 게임은 그대로 한다.
      }
    },
    [key],
  )
  return [value, set]
}

/** 0→1→0을 오가는 값. running이 false면 그 자리에 멈춘다. speed는 1초에 가는 거리(0~1 한 번이 1) */
export function useOsc(speed: number, running = true): number {
  const [v, setV] = useState(0)
  const phase = useRef(0)
  useEffect(() => {
    if (!running) return
    let raf = 0
    let last = performance.now()
    const loop = (t: number) => {
      phase.current = (phase.current + ((t - last) / 1000) * speed) % 2
      last = t
      setV(phase.current < 1 ? phase.current : 2 - phase.current)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [speed, running])
  return v
}

/** 기기 시간대 기준 오늘 날짜 */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}

export function buzz(ms = 10) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // 진동을 못 쓰는 기기
  }
}

export const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

/** 잠시 보였다 사라지는 한 줄 */
export function useFlash(ms = 1400): [string, (text: string) => void] {
  const [text, setText] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = useCallback(
    (next: string) => {
      clearTimeout(timer.current)
      setText(next)
      timer.current = setTimeout(() => setText(''), ms)
    },
    [ms],
  )
  return [text, show]
}
