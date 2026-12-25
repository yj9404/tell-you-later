// 웹판과 토스 미니앱(toss/)이 같은 화면 코드를 쓰면서 다르게 동작해야 하는 부분.
// 웹판은 기본값(DEFAULT_PLATFORM)을 쓰고, 미니앱은 toss/src에서 PlatformContext로 바꿔 넣는다.
// 미니앱에서 쓰는 SDK(@apps-in-toss/web-framework)는 웹판 번들에 들어오지 않게 여기서 import하지 않는다.
import { createContext, useContext, type ComponentType, type MouseEvent, type ReactNode } from 'react'
import type { Lang } from './i18n/lang.ts'
import type { Strings } from './i18n/ko.ts'

export interface RemindSource {
  from: string
  unlockAt: Date
  /** 링크별 짧은 해시(src/lib/codec.ts linkHash) */
  uid: string
  /** 편지 링크의 # 뒤 */
  fragment: string
  to: string
}

/** 받는 사람 잠김 화면의 '나중에 알려 주기' 버튼. 웹판은 캘린더 저장, 미니앱은 토스 알림 신청이다. */
/** onSaveCalendar가 없으면 잠김 화면에 캘린더(알림) 버튼을 그리지 않는다. */
export type UseRemind = (src: RemindSource) => { onSaveCalendar?: (e: MouseEvent<HTMLElement>) => void; overlay: ReactNode }

export interface Platform {
  /** 본문 최대 글자 수. 미니앱은 공유 링크 길이 때문에 더 짧다 */
  bodyMax: number
  /** 쓰기 화면 위의 다른 언어 링크. 미니앱은 다른 페이지로 나가는 링크를 둘 수 없다 */
  langLink: boolean
  /** 쓰기 화면 머리 오른쪽에 둘 요소(미니앱: 편지함 버튼). 있으면 언어 링크 자리에 그린다 */
  writeHeadAction?: ReactNode
  /** 화면 문구 덮어쓰기 */
  strings?: (s: Strings, lang: Lang) => Strings
  useRemind?: UseRemind
  /** 받는 사람 잠김 화면 위에 함께 그릴 요소(미니앱: 기다리는 동안 하는 미니게임) */
  LockedExtra?: ComponentType<{ uid: string; themeId: string }>
}

export const DEFAULT_PLATFORM: Platform = { bodyMax: 2000, langLink: true }

export const PlatformContext = createContext<Platform>(DEFAULT_PLATFORM)
export const usePlatform = (): Platform => useContext(PlatformContext)
