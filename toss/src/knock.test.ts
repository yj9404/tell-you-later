import { describe, expect, it } from 'vitest'
import { COMBO_MS, EMPTY, knock, milestone } from './knock.ts'

describe('knock', () => {
  it('빨리 두드리면 콤보가 이어지고, 늦으면 1부터 다시 센다', () => {
    let s = knock(EMPTY, 10_000)
    s = knock(s, 10_000 + COMBO_MS)
    s = knock(s, 10_000 + COMBO_MS * 2)
    expect(s).toMatchObject({ total: 3, combo: 3, best: 3 })
    s = knock(s, 10_000 + COMBO_MS * 4)
    expect(s).toMatchObject({ total: 4, combo: 1, best: 3 })
  })
  it('정해진 횟수에서만 한 줄이 나온다', () => {
    expect(milestone(10)).toBeTruthy()
    expect(milestone(11)).toBeNull()
  })
})
