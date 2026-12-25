// 잠긴 편지 '두드리기'의 순수 로직. 화면은 Knock.tsx.

/** 이 간격 안에 다시 두드리면 연타(콤보)가 이어진다 */
export const COMBO_MS = 700

export interface KnockState {
  total: number
  combo: number
  best: number
  last: number
}

export const EMPTY: KnockState = { total: 0, combo: 0, best: 0, last: 0 }

export function knock(s: KnockState, now: number): KnockState {
  const combo = now - s.last <= COMBO_MS ? s.combo + 1 : 1
  return { total: s.total + 1, combo, best: Math.max(s.best, combo), last: now }
}

const MILESTONES: Record<number, string> = {
  10: '안에서 뭔가 바스락거려요',
  50: '자물쇠가 살짝 헐거워진 것 같아요',
  100: '100번! 그래도 시간이 돼야 열려요',
  300: '편지도 당신이 궁금한가 봐요',
  500: '500번… 정말 기다리고 있군요',
  1000: '1,000번. 이 편지는 꼭 읽어야겠네요',
}

/** 딱 그 횟수에 닿았을 때 띄울 한 줄 */
export const milestone = (total: number): string | null => MILESTONES[total] ?? null
