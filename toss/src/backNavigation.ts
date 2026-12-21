import { useEffect } from 'react'
import { graniteEvent } from '@apps-in-toss/web-framework'
import { currentDepth, paths, replaceRoute } from './router.ts'

// 앱인토스의 시스템 뒤로 가기(내비게이션 바·안드로이드 키)는 web history를 따르지 않고 미니앱을 닫는다
// (연봉체크 실기기 확인). 그래서 첫 화면(쓰기)이 아닌 곳에서는 backEvent를 구독해 직접 처리한다.

export function handleSystemBack(): void {
  if (currentDepth() > 0) history.back()
  else replaceRoute(paths.write)
}

function subscribe(): () => void {
  try {
    return graniteEvent.addEventListener('backEvent', {
      onEvent: handleSystemBack,
      onError: (err) => console.warn('backEvent 오류', err),
    })
  } catch (err) {
    console.warn('backEvent 구독 실패', err)
    return () => {}
  }
}

/** 라우트가 바뀔 때마다 구독을 새로 하고, 쓰기 화면이면 구독하지 않아 뒤로 가기가 미니앱을 닫는다. */
export function useSystemBack(atHome: boolean, routeKey: string): void {
  useEffect(() => {
    if (atHome) return
    let unsubscribe: (() => void) | null = subscribe()
    const release = () => {
      unsubscribe?.()
      unsubscribe = null
    }
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted && !unsubscribe) unsubscribe = subscribe()
    }
    window.addEventListener('pagehide', release)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('pagehide', release)
      window.removeEventListener('pageshow', restore)
      release()
    }
  }, [atHome, routeKey])
}
