import type { ReactNode } from 'react'
import s from './games.module.css'

// 미니게임 공통 틀. 테마 버튼 바로 위에 들어가는 흰 카드다.

export interface GameProps {
  /** 편지 링크별 해시. 기록이 편지마다 따로 쌓인다 */
  uid: string
}

/** localStorage 키. 한번 배포하면 바꾸지 않는다(기록이 사라진다) */
export const k = (game: string, uid: string) => `tyl.g.${game}.${uid}`
export const fmt = (n: number) => n.toLocaleString('ko-KR')

let seq = 0
export const nextId = () => ++seq

export function Card({ title, side, children }: { title: string; side?: string; children: ReactNode }) {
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
