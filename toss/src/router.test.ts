import { describe, expect, it } from 'vitest'
import { deepLinkHash, letterDeepLink, parse, testLetterDeepLink } from './router.ts'

describe('라우트', () => {
  it('해시를 화면으로 바꾼다', () => {
    expect(parse('')).toEqual({ name: 'write' })
    expect(parse('#/done')).toEqual({ name: 'done' })
    expect(parse('#/inbox')).toEqual({ name: 'inbox' })
    expect(parse('#/inbox?id=abcd1234ef')).toEqual({ name: 'saved', id: 'abcd1234ef' })
    expect(parse('#/inbox?id=../x')).toEqual({ name: 'inbox' })
    expect(parse('#v1.AAAA_-')).toEqual({ name: 'letter', fragment: 'v1.AAAA_-' })
  })

  it('공유 딥링크를 편지 해시로 바꾼다', () => {
    const url = new URL(letterDeepLink('v1.Ab-_9'))
    expect(url.protocol).toBe('intoss:')
    expect(deepLinkHash('/letter', '?l=v1.Ab-_9')).toBe('v1.Ab-_9')
    expect(deepLinkHash('/letter/', '?l=v1.<script>')).toBeNull()
  })

  it('알림 딥링크를 편지함 해시로 바꾼다', () => {
    expect(deepLinkHash('/inbox', '?id=abcd1234ef')).toBe('/inbox?id=abcd1234ef')
    expect(deepLinkHash('/inbox', '')).toBe('/inbox')
  })

  it('테스트 스킴 링크를 만들고 다시 읽는다', () => {
    const url = new URL(testLetterDeepLink('dep-1', 'v1.Ab'))
    expect(url.protocol).toBe('intoss-private:')
    // 콘솔 QR과 같이 호스트가 앱 이름이어야 열린다
    expect(url.host).toBe('tell-you-later')
    expect(url.searchParams.get('_deploymentId')).toBe('dep-1')
    expect(deepLinkHash(url.pathname, url.search)).toBe('v1.Ab')
  })

  it('테스트 스킴의 queryParams(JSON)도 읽는다', () => {
    const q = new URLSearchParams({ _deploymentId: 'x', queryParams: JSON.stringify({ l: 'v1.Zz' }) })
    expect(deepLinkHash('/letter', `?${q}`)).toBe('v1.Zz')
  })
})
