import { describe, expect, it } from 'vitest'
import { sheetTitleLines } from './remind.tsx'

describe('sheetTitleLines', () => {
  it('날짜와 시각 사이에서 줄을 나눈다', () => {
    expect(sheetTitleLines('2027년 1월 1일 금요일 15시')).toEqual(['2027년 1월 1일 금요일', '15시에 열려요'])
    expect(sheetTitleLines('2027년 1월 1일 금요일 9시 30분')).toEqual(['2027년 1월 1일 금요일', '9시 30분에 열려요'])
  })
})
