import type { ComponentType } from 'react'
import type { GameProps } from './card.tsx'
import { Angle } from './angle.tsx'
import { Bubbles } from './bubbles.tsx'
import { Flower } from './flower.tsx'
import { Fortune } from './fortune.tsx'
import { Guess } from './guess.tsx'
import { Hearts } from './hearts.tsx'
import { Plane } from './plane.tsx'
import { Refresh } from './refresh.tsx'
import { Rhythm } from './rhythm.tsx'
import { Scratch } from './scratch.tsx'
import { Shell } from './shell.tsx'
import { Stamp } from './stamp.tsx'

// 잠긴 편지를 기다리는 동안 하는 미니게임. 테마마다 하나씩, 잠김 화면의 버튼 바로 위에 들어간다.
// 기록은 이 기기의 localStorage에만 둔다(편지마다 따로, 운세만 하루 한 번 편지와 상관없이).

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
