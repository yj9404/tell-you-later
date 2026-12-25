import type { ComponentType, MouseEvent, ReactNode } from 'react'
import type { Lang } from '../i18n/lang.ts'

export interface Tint {
  hex: string
  /** 색 버튼의 aria 이름 */
  name: Record<Lang, string>
}


/** 테마 컴포넌트가 받는 편지 정보. 본문은 여기 없다(열린 뒤에만 따로 전달). */
export interface LetterInfo {
  /** 받는 사람. 미리보기에서 이름을 비워 두면 자리표시 글("받는 사람")이 들어간다 */
  to: string
  /** 미리보기에서 받는 사람을 비워 둔 경우 true. 이름을 부르는 말(“지민아”)을 빼는 데 쓴다 */
  toEmpty?: boolean
  from: string
  /** 색을 고르는 테마에서 고른 색. 그 외에는 null */
  tint: string | null
  createdAt: Date
  unlockAt: Date
}

/** waiting: 개봉 전 / opening: 열쇠를 받아 푸는 중 / error: 실패 */
export type LockStatus = 'waiting' | 'opening' | 'error'

export interface LockedProps {
  letter: LetterInfo
  /** 1초마다 갱신되는 현재 시각(ms) */
  now: number
  status: LockStatus
  /** status가 error일 때의 원인 */
  error?: string
  onRetry: () => void
  /** 데스크톱에서는 누른 버튼 옆에 메뉴를 띄우므로 클릭 이벤트를 그대로 넘긴다 */
  /** 없으면 버튼을 그리지 않는다(토스판: 5분 안에 열리는 편지) */
  onSaveCalendar?: (e: MouseEvent<HTMLElement>) => void
  onWrite: () => void
  /** 버튼 위에 함께 그릴 요소(토스판: 기다리는 동안 하는 미니게임) */
  extra?: ReactNode
  /** 쓰기 화면의 미리보기 중. 밖으로 나가는 버튼(나도 쓰기, 캘린더 저장)을 비활성으로 둔다 */
  preview?: boolean
}

export interface OpenProps {
  letter: LetterInfo
  text: string
  /** 처음 여는 링크이고 모션을 줄이지 않은 경우에만 true */
  autoplay: boolean
  /** 모션 줄이기 설정. true면 다시 보기도 연출 없이 보여준다 */
  reducedMotion: boolean
  onReply: () => void
  /** 쓰기 화면의 미리보기 중. 밖으로 나가는 버튼(답장)을 비활성으로 둔다. 스크롤·한 번에 보기·다시 보기는 그대로 된다 */
  preview?: boolean
}

/** 쓰기 화면의 테마 타일 */
export interface ThemeTile {
  /** 없으면 고른 색 */
  bg?: string
  /** 없으면 고른 색 */
  markBg?: string
  markW: string
  markH: string
  markRadius: string
}

/** 쓰기 화면의 미리보기 상자 */
export interface ThemePreview {
  /** 없으면 고른 색 */
  bg?: string
  fg: string
  font: string
  /** 'TINT'면 고른 색 */
  bubbleBg: string
  bubbleFg: string
  radius: string
  pad: string
  size: string
}

export interface Theme {
  id: string
  /** 링크에 들어가는 번호. 한번 배포하면 바꾸지 않는다 */
  code: number
  /** 쓰기 화면 칩의 이름. en이 없으면 영어판 쓰기 화면에서 숨기고, 받은 링크는 한국어로 보여준다 */
  name: { ko: string } & Partial<Record<Exclude<Lang, 'ko'>, string>>
  /** 색을 고르는 테마만. 링크에는 인덱스가 들어가므로 한번 배포하면 순서를 바꾸지 않는다 */
  tints: readonly Tint[] | null
  /** Google Fonts css2의 family 값. 이 테마를 열 때만 불러온다. 라틴 글자가 약한 글꼴은 en에 따로 둔다(없으면 ko) */
  fonts: { ko: readonly string[] } & Partial<Record<Exclude<Lang, 'ko'>, readonly string[]>>
  tile: ThemeTile
  preview: ThemePreview
  Locked: ComponentType<LockedProps>
  Open: ComponentType<OpenProps>
}
