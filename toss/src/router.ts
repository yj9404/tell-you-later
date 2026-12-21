import { useEffect, useState } from 'react'

// 해시 라우팅. 번들 경로와 관계없이 새로고침·뒤로 가기가 동작한다.
//   ''              쓰기
//   '/done'         링크 완성(방금 만든 편지는 메모리에만 있어 없으면 쓰기로 돌아간다)
//   '/inbox'        편지함
//   '/inbox?id=…'   편지함에 저장해 둔 편지 하나(알림을 누르면 여기로 온다)
//   'v1.…'          편지(공유 링크로 받은 것)
// 공유·알림 딥링크(intoss://tell-you-later/letter?l=…, /inbox?id=…)는 경로·쿼리로 들어오므로 시작할 때 해시로 바꾼다.

export type Route =
  | { name: 'write' }
  | { name: 'done' }
  | { name: 'inbox' }
  | { name: 'saved'; id: string }
  | { name: 'letter'; fragment: string }

const ID = /^[a-z0-9]{8,32}$/

export function parse(hash: string): Route {
  const text = hash.replace(/^#/, '')
  if (/^v\d+\./.test(text)) return { name: 'letter', fragment: text }
  const [path, query = ''] = text.split('?')
  if (path === '/done') return { name: 'done' }
  if (path === '/inbox') {
    const id = new URLSearchParams(query).get('id')
    return id && ID.test(id) ? { name: 'saved', id } : { name: 'inbox' }
  }
  return { name: 'write' }
}

export const paths = {
  write: '/',
  done: '/done',
  inbox: '/inbox',
  saved: (id: string) => `/inbox?id=${id}`,
  letter: (fragment: string) => fragment,
}

/** 공유 링크로 받는 사람이 여는 딥링크. 편지 링크의 # 뒤(v1.…)를 l에 그대로 담는다(base64url이라 인코딩이 필요 없다). */
export const letterDeepLink = (fragment: string) => `intoss://tell-you-later/letter?l=${fragment}`

/**
 * 출시 전 테스트 번들용 딥링크. intoss://는 출시 후에만 열리므로 콘솔 QR과 같은 테스트 스킴을 쓴다.
 * 호스트는 앱 이름(콘솔 QR: intoss-private://tell-you-later?_deploymentId=…). 문서 예시의 appsintoss는 자리표시자다.
 * deploymentId는 실행 중인 번들의 값(getAppsInTossGlobals)이다.
 */
export const testLetterDeepLink = (deploymentId: string, fragment: string) =>
  `intoss-private://tell-you-later/letter?_deploymentId=${deploymentId}&queryParams=${encodeURIComponent(JSON.stringify({ l: fragment }))}`

/**
 * 딥링크의 경로·쿼리를 해시 라우트로 바꾼다. 해당 없으면 null.
 * 테스트 스킴(intoss-private)은 쿼리를 queryParams(JSON)로 넘길 수 있어 그것도 읽는다.
 */
export function deepLinkHash(pathname: string, search: string): string | null {
  const params = new URLSearchParams(search)
  const extra = params.get('queryParams')
  if (extra) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(extra) as Record<string, unknown>)) params.set(k, String(v))
    } catch {
      // 무시
    }
  }
  const path = pathname.replace(/\/+$/, '')
  const letter = params.get('l')
  // 테스트 스킴은 쿼리를 queryParams(JSON)로만 넘기므로, queryParams가 있으면 경로와 관계없이 l을 편지로 연다.
  if ((path.endsWith('/letter') || extra) && letter && /^v\d+\.[A-Za-z0-9_-]+$/.test(letter)) return letter
  const id = params.get('id')
  if (path.endsWith('/inbox')) return id && ID.test(id) ? paths.saved(id) : paths.inbox
  return null
}

let entry: 'share' | 'push' | null = null

/** 이번 실행이 공유 링크·알림으로 시작했는지(분석용). */
export const entryType = () => entry

/** 시작할 때 한 번 부른다. 해시가 비어 있고 딥링크 경로로 들어왔으면 해당 화면 해시로 바꾼다. */
export function applyDeepLink(): void {
  if (window.location.hash.replace(/^#\/?/, '')) return
  const hash = deepLinkHash(window.location.pathname, window.location.search)
  if (!hash) return
  history.replaceState(null, '', `${window.location.pathname}#${hash}`)
  const route = parse(hash)
  entry = route.name === 'letter' ? 'share' : route.name === 'saved' ? 'push' : null
}

// 앱 안 이동 깊이. 시스템 뒤로 가기(backNavigation.ts)가 앱 안에서 뒤로 갈지, 쓰기 화면으로 갈지 정한다.
// 각 기록의 history.state에 깊이를 찍어 두고 hashchange·popstate 때 읽는다. history.length는 앱 밖 기록까지 세서 쓰지 않는다.
type DepthState = { depth: number }
let depth = 0
let tracking = false

function stateDepth(): number | null {
  const state = history.state as Partial<DepthState> | null
  return typeof state?.depth === 'number' ? state.depth : null
}

function stamp(value: number): void {
  depth = value
  history.replaceState({ ...(history.state as object | null), depth: value } satisfies DepthState, '')
}

function syncDepth(): void {
  const known = stateDepth()
  if (known === null) stamp(depth + 1)
  else depth = known
}

/** 시작할 때 applyDeepLink 다음에 한 번 부른다. */
export function initDepthTracking(): void {
  stamp(0)
  if (tracking) return
  tracking = true
  window.addEventListener('popstate', syncDepth)
  window.addEventListener('hashchange', syncDepth)
}

export const currentDepth = () => depth

export function navigate(href: string): void {
  window.location.hash = href.replace(/^#/, '')
  window.scrollTo(0, 0)
}

/** 기록을 새로 쌓지 않고 지금 화면의 해시만 바꾼다. 화면이 따라오도록 hashchange를 직접 낸다. */
export function replaceRoute(href: string): void {
  const oldURL = window.location.href
  history.replaceState({ ...(history.state as object | null), depth } satisfies DepthState, '', `#${href.replace(/^#/, '')}`)
  if (window.location.href !== oldURL) window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }))
  window.scrollTo(0, 0)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))
  useEffect(() => {
    const onChange = () => {
      const next = parse(window.location.hash)
      setRoute((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    window.addEventListener('hashchange', onChange)
    window.addEventListener('popstate', onChange)
    return () => {
      window.removeEventListener('hashchange', onChange)
      window.removeEventListener('popstate', onChange)
    }
  }, [])
  return route
}
