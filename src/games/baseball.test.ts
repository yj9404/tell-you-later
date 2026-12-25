import { describe, expect, it } from 'vitest'
import { isCode, makeSecret, score } from './baseball.ts'

describe('숫자야구 채점', () => {
  it('다 맞으면 4S', () => {
    expect(score('1234', '1234')).toEqual({ s: 4, b: 0 })
    expect(score('0000', '0000')).toEqual({ s: 4, b: 0 })
  })

  it('하나도 없으면 아웃', () => {
    expect(score('1234', '5678')).toEqual({ s: 0, b: 0 })
    expect(score('0000', '1111')).toEqual({ s: 0, b: 0 })
  })

  it('겹치지 않는 숫자', () => {
    expect(score('1234', '4321')).toEqual({ s: 0, b: 4 })
    expect(score('1234', '1243')).toEqual({ s: 2, b: 2 })
    expect(score('1234', '1567')).toEqual({ s: 1, b: 0 })
    expect(score('1234', '5123')).toEqual({ s: 0, b: 3 })
  })

  it('겹치는 숫자는 스트라이크 자리를 빼고 센다', () => {
    expect(score('1123', '1213')).toEqual({ s: 2, b: 2 })
    expect(score('1123', '1111')).toEqual({ s: 2, b: 0 })
    expect(score('1123', '2111')).toEqual({ s: 1, b: 2 })
    expect(score('1122', '2211')).toEqual({ s: 0, b: 4 })
    expect(score('1222', '2111')).toEqual({ s: 0, b: 2 })
  })

  it('0이 들어간 경우', () => {
    expect(score('0000', '0001')).toEqual({ s: 3, b: 0 })
    expect(score('0000', '1000')).toEqual({ s: 3, b: 0 })
    expect(score('0007', '7000')).toEqual({ s: 2, b: 2 })
    expect(score('1000', '0001')).toEqual({ s: 2, b: 2 })
    expect(score('0123', '0000')).toEqual({ s: 1, b: 0 })
  })

  it('비밀번호는 늘 네 자리', () => {
    expect(makeSecret(() => 0)).toBe('0000')
    expect(makeSecret(() => 0.0042)).toBe('0042')
    expect(makeSecret(() => 0.99999999)).toBe('9999')
    for (let i = 0; i < 200; i++) expect(isCode(makeSecret())).toBe(true)
  })

  it('저장값 검사', () => {
    expect(isCode('0123')).toBe(true)
    expect(isCode('123')).toBe(false)
    expect(isCode(1234)).toBe(false)
    expect(isCode('12a4')).toBe(false)
  })
})
