import { defineConfig } from '@apps-in-toss/web-framework/config'

// appName은 앱인토스 콘솔에 등록한 이름과 같아야 한다. 공유 딥링크(intoss://tell-you-later/…)와
// 푸시 템플릿 코드(tell-you-later-…)도 이 이름으로 시작한다.
export default defineConfig({
  appName: 'tell-you-later',
  brand: {
    primaryColor: '#111111',
  },
  permissions: [],
  webBundleDir: 'dist',
})
