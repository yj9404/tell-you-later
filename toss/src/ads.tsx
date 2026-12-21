import { useEffect, useRef, useState } from 'react'
import { Ads } from '@apps-in-toss/web-framework'

// 배너 광고. 링크 완성 화면과 편지함의 맨 아래(스크롤 끝)에만 둔다. 편지를 읽는 화면·잠김 화면에는 두지 않는다.
// 광고 그룹 ID가 없거나 지원하지 않는 환경(브라우저)이거나 광고가 없으면 자리를 만들지 않는다.
const AD_GROUP_ID = import.meta.env.VITE_BANNER_AD_GROUP_ID ?? ''

let initPromise: Promise<boolean> | null = null

function initBanner(): Promise<boolean> {
  initPromise ??= new Promise((resolve) => {
    try {
      if (!Ads.initializeBanner.isSupported() || !Ads.attachBanner.isSupported()) return resolve(false)
      Ads.initializeBanner({
        callbacks: {
          onInitialized: () => resolve(true),
          onInitializationFailed: () => resolve(false),
        },
      })
    } catch {
      resolve(false)
    }
  })
  return initPromise
}

export function BannerAd({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!AD_GROUP_ID) return
    let cancelled = false
    let banner: { destroy: () => void } | undefined
    void initBanner().then((ok) => {
      if (cancelled) return
      if (!ok || !ref.current) return setFailed(true)
      try {
        banner = Ads.attachBanner(AD_GROUP_ID, ref.current, {
          theme: 'light',
          tone: 'blackAndWhite',
          variant: 'expanded',
          callbacks: {
            onNoFill: () => setFailed(true),
            onAdFailedToRender: () => setFailed(true),
          },
        })
      } catch {
        setFailed(true)
      }
    })
    return () => {
      cancelled = true
      banner?.destroy()
    }
  }, [])

  if (!AD_GROUP_ID || failed) return null
  return <div ref={ref} className={className} />
}
