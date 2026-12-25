// 0000~9999 숫자야구 채점. 같은 숫자가 겹칠 수 있다.

export interface Score {
  s: number
  b: number
}

/** 스트라이크는 같은 자리 같은 숫자. 볼은 스트라이크 자리를 뺀 나머지에서 숫자별로 겹치는 개수의 합 */
export function score(secret: string, guess: string): Score {
  const n = Math.min(secret.length, guess.length)
  const left = new Array<number>(10).fill(0) // 비밀번호에 남은 숫자 개수
  const right = new Array<number>(10).fill(0) // 입력에 남은 숫자 개수
  let s = 0
  for (let i = 0; i < n; i++) {
    if (secret[i] === guess[i]) s++
    else {
      left[Number(secret[i])]++
      right[Number(guess[i])]++
    }
  }
  let b = 0
  for (let d = 0; d < 10; d++) b += Math.min(left[d], right[d])
  return { s, b }
}

/** 0000~9999 중 하나 */
export const makeSecret = (rand = Math.random) => String(Math.floor(rand() * 10000) % 10000).padStart(4, '0')

export const isCode = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v)
