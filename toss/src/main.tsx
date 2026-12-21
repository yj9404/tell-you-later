import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/base.css'
import { TossApp } from './TossApp.tsx'
import { applyDeepLink, initDepthTracking } from './router.ts'

// 공유·알림 딥링크로 들어왔으면 그 화면 해시로 바꾸고, 시스템 뒤로 가기가 쓸 앱 안 이동 깊이를 세기 시작한 뒤 그린다.
applyDeepLink()
initDepthTracking()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TossApp />
  </StrictMode>,
)
