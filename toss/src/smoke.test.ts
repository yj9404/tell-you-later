// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { encodeLink } from '../../src/lib/codec.ts'
import { roundForTime } from '../../src/lib/drand.ts'
import { TossApp } from './TossApp.tsx'
import { keepLetter, listLetters } from './letters.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never
window.scrollTo = () => {}
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

function fakeFragment(openAt: number): string {
  // 본문은 열지 않으므로 길이만 맞춘 가짜 암호문이면 된다.
  return encodeLink({ theme: 1, tint: 0, round: roundForTime(openAt), created: 0, to: '지민', from: '하나', body: new Uint8Array(200) })
}

async function render(hash: string) {
  history.replaceState(null, '', `/${hash}`)
  document.body.innerHTML = '<div id="root"></div>'
  const root = createRoot(document.getElementById('root')!)
  await act(async () => root.render(createElement(TossApp)))
  await act(async () => new Promise((r) => setTimeout(r, 50)))
  return root
}

describe('미니앱 화면', () => {
  it('쓰기 화면에 편지함 버튼이 있고 언어 링크는 없다', async () => {
    const root = await render('')
    expect(document.body.textContent).toContain('편지함')
    expect(document.querySelector('a[href="/en/"]')).toBeNull()
    expect(document.body.textContent).toContain('/ 1,000')
    root.unmount()
  })

  it('받은 편지를 열면 편지함에 남고 알림 버튼이 보인다', async () => {
    const fragment = fakeFragment(Date.now() + 86400_000)
    const root = await render(`#${fragment}`)
    expect(document.body.innerHTML).toContain('열리는 날 알림 받기')
    const all = await listLetters()
    expect(all.find((l) => l.fragment === fragment)?.kind).toBe('received')
    root.unmount()
  })

  it('알림으로 들어오면 편지함에서 찾아 그 편지를 연다', async () => {
    const fragment = fakeFragment(Date.now() + 3 * 86400_000)
    const saved = await keepLetter(fragment, 'received')
    const root = await render(`#/inbox?id=${saved!.id}`)
    expect(location.hash).toBe(`#${fragment}`)
    root.unmount()
  })

  it('편지함에 저장한 편지가 목록에 나온다', async () => {
    const root = await render('#/inbox')
    expect(document.body.textContent).toContain('하나의 편지')
    expect(document.body.textContent).toContain('알림 받기')
    root.unmount()
  })
})
