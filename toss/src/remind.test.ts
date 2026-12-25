import { describe, expect, it } from 'vitest'
import { enoughLead, LEAD_MS, sheetTitleLines } from './remind.tsx'

describe('sheetTitleLines', () => {
  it('날짜와 시각 사이에서 줄을 나눈다', () => {
    expect(sheetTitleLines('2027년 1월 1일 금요일 15시')).toEqual(['2027년 1월 1일 금요일', '15시에 열려요'])
    expect(sheetTitleLines('2027년 1월 1일 금요일 9시 30분')).toEqual(['2027년 1월 1일 금요일', '9시 30분에 열려요'])
  })
})

describe('enoughLead', () => {
  it('여는 시각까지 5분 이상 남아야 알림을 받는다', () => {
    const now = 1_000_000_000_000
    expect(LEAD_MS).toBe(5 * 60_000)
    expect(enoughLead(now + LEAD_MS, now)).toBe(true)
    expect(enoughLead(now + LEAD_MS - 1, now)).toBe(false)
    expect(enoughLead(new Date(now - 1), now)).toBe(false)
  })
})
