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

// 전면 광고. 편지를 잠그고 링크 완성 화면으로 넘어갈 때 한 번만 띄운다(앱을 켤 때·끌 때는 정책상 금지).
// 앱을 켤 때 미리 불러 두고, 링크 완성 화면이 뜬 뒤 보여 준다. 광고가 화면 전환을 막지 않도록
// 닫힘 이벤트를 기다리지 않는다(Android 토스 5.255.0은 dismissed가 오지 않는다).
const INTERSTITIAL_ID = import.meta.env.VITE_INTERSTITIAL_AD_GROUP_ID ?? ''

let loaded = false
let shownThisSession = false

function fullScreenSupported(): boolean {
  try {
    return Ads.loadFullScreenAd.isSupported() && Ads.showFullScreenAd.isSupported()
  } catch {
    return false
  }
}

/** 앱 시작 때 한 번 부른다. 불러 두기만 하고 보여 주지 않는다. */
export function preloadInterstitial(): void {
  if (!INTERSTITIAL_ID || loaded || shownThisSession || !fullScreenSupported()) return
  try {
    Ads.loadFullScreenAd({
      options: { adGroupId: INTERSTITIAL_ID },
      onEvent: (e) => {
        if (e.type === 'loaded') loaded = true
      },
      onError: () => {
        loaded = false
      },
    })
  } catch {
    loaded = false
  }
}

/** 편지를 만든 직후 링크 완성 화면에서 부른다. 이번 실행에서 처음이고 미리 불러 둔 광고가 있을 때만 보여 준다. */
export function showInterstitialOnce(): void {
  if (!INTERSTITIAL_ID || !loaded || shownThisSession) return
  shownThisSession = true
  loaded = false
  try {
    Ads.showFullScreenAd({
      options: { adGroupId: INTERSTITIAL_ID },
      onEvent: () => {},
      onError: () => {},
    })
  } catch {
    // 광고를 못 띄워도 화면은 그대로 쓴다.
  }
}
