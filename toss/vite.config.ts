/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import aitDevtools from '@apps-in-toss/devtools/unplugin'

// 화면 코드는 ../src(웹판)를 그대로 쓴다. react·tlock-js·drand-client는 루트 node_modules 하나만 쓰도록
// 이 폴더에는 설치하지 않는다(두 벌이 섞이면 React 훅이 깨진다).
//
// 테스트 번들(npm run build:qa): 운영 설정(.env.production)을 그대로 쓰고 광고 ID는 공식 테스트 ID로 바꾼다.
// 광고 자리를 폰에서 확인할 수 있게 운영 ID가 비어 있어도 테스트 ID를 넣는다.
// 실제 광고 ID로 테스트하면 앱인토스 광고 정책 위반이다.
export default defineConfig(({ mode }) => {
  if (mode === 'qa') {
    const env = loadEnv('production', process.cwd(), 'VITE_')
    Object.assign(process.env, env, {
      VITE_BANNER_AD_GROUP_ID: 'ait-ad-test-banner-id',
      VITE_INTERSTITIAL_AD_GROUP_ID: 'ait-ad-test-interstitial-id',
    })
  }
  return {
    // 번들은 토스 앱이 정한 경로에서 열리므로 자산 경로를 상대 경로로 둔다.
    base: './',
    plugins: [aitDevtools.vite(), react()],
    resolve: { dedupe: ['react', 'react-dom', 'tlock-js', 'drand-client'] },
    // tlock-js가 BigInt를 쓰므로 es2020 이상이어야 한다.
    build: { target: 'es2020' },
    test: { include: ['src/**/*.test.ts'], environment: 'node' },
  }
})
