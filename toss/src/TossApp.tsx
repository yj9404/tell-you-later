import { useCallback, useEffect, useMemo, useState } from 'react'
import { LangContext } from '../../src/i18n/index.ts'
import { loadFonts } from '../../src/lib/fonts.ts'
import { PlatformContext, type Platform } from '../../src/platform.ts'
import { View } from '../../src/screens/View.tsx'
import { Write, type Created, type Prefill } from '../../src/screens/Write.tsx'
import s from '../../src/screens/screens.module.css'
import { preloadInterstitial, showInterstitialOnce } from './ads.tsx'
import { useSystemBack } from './backNavigation.ts'
import { findLetter, keepLetter, type SavedLetter } from './letters.ts'
import { useTossRemind } from './remind.tsx'
import { navigate, paths, replaceRoute, useRoute } from './router.ts'
import { Inbox } from './screens/Inbox.tsx'
import { TossDone } from './screens/TossDone.tsx'
import { WaitGame } from '../../src/games/games.tsx'
import { tossStrings } from './strings.ts'
import t2 from './toss.module.css'

// 공유 링크로 보낼 수 있는 길이 때문에 웹판(2,000자)보다 짧게 둔다.
// TODO(실기기): Share.createLink에 넣을 수 있는 경로 길이를 시험해 이 값을 정한다.
const BODY_MAX = 1000

export function TossApp() {
  const platform: Platform = useMemo(
    () => ({
      bodyMax: BODY_MAX,
      langLink: false,
      strings: tossStrings,
      useRemind: useTossRemind,
      LockedExtra: WaitGame,
      writeHeadAction: (
        <button type="button" className={t2.headButton} onClick={() => navigate(paths.inbox)}>
          편지함
        </button>
      ),
    }),
    [],
  )
  return (
    <LangContext.Provider value="ko">
      <PlatformContext.Provider value={platform}>
        <Screens />
      </PlatformContext.Provider>
    </LangContext.Provider>
  )
}

function Screens() {
  const route = useRoute()
  const [created, setCreated] = useState<Created | null>(null)
  const [prefill, setPrefill] = useState<Prefill | null>(null)
  const routeKey = route.name === 'letter' ? route.fragment : route.name === 'saved' ? route.id : route.name
  useSystemBack(route.name === 'write', routeKey)

  useEffect(() => {
    document.documentElement.lang = 'ko'
    loadFonts(['Noto+Sans+KR:wght@400;700;900'])
    preloadInterstitial()
  }, [])

  // 편지를 잠근 직후: 링크 완성 화면으로 넘기고, 화면이 뜬 뒤 전면 광고(이번 실행에서 한 번)를 띄운다.
  const onCreated = useCallback((c: Created) => {
    setCreated(c)
    navigate(paths.done)
    window.setTimeout(showInterstitialOnce, 400)
  }, [])

  const startWriting = useCallback((fill: Prefill | null) => {
    setCreated(null)
    setPrefill(fill)
    navigate(paths.write)
  }, [])

  const openSaved = useCallback((l: SavedLetter) => navigate(paths.letter(l.fragment)), [])

  switch (route.name) {
    case 'letter':
      return <ReceivedLetter key={route.fragment} fragment={route.fragment} onWrite={startWriting} />
    case 'saved':
      return <SavedLetterRoute key={route.id} id={route.id} onWrite={() => startWriting(null)} />
    case 'inbox':
      return <Inbox onOpen={openSaved} onWrite={() => startWriting(null)} />
    case 'done':
      if (created) {
        return (
          <TossDone
            created={created}
            onPreview={() => navigate(paths.letter(created.fragment))}
            onNew={() => startWriting(null)}
            onInbox={() => navigate(paths.inbox)}
          />
        )
      }
      return <Write prefill={prefill} onCreated={onCreated} />
    case 'write':
      return <Write prefill={prefill} onCreated={onCreated} />
  }
}

/** 받은 편지. 토스에서 연 편지는 편지함에 둔다(링크는 이 기기에만 저장된다). */
function ReceivedLetter({ fragment, onWrite }: { fragment: string; onWrite: (fill: Prefill | null) => void }) {
  useEffect(() => {
    void keepLetter(fragment, 'received')
  }, [fragment])
  return <View fragment={fragment} onWrite={onWrite} />
}

/** 알림을 눌러 들어온 경우: 편지함에서 id로 링크를 찾아 그 편지로 바꾼다. */
function SavedLetterRoute({ id, onWrite }: { id: string; onWrite: () => void }) {
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    void findLetter(id).then((l) => (l ? replaceRoute(paths.letter(l.fragment)) : setMissing(true)))
  }, [id])
  if (!missing) return null
  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.title}>
          이 기기에서
          <br />
          편지를 찾지 못했어요
        </h1>
        <p className={s.lead}>편지 링크는 이 기기에만 저장돼요. 기기를 바꿨거나 토스 앱을 다시 설치했다면, 받은 편지 링크를 다시 열어 주세요.</p>
      </div>
      <div className={s.bottom}>
        <button type="button" className={s.secondary} onClick={() => navigate(paths.inbox)}>
          편지함 보기
        </button>
        <button type="button" className={s.primary} onClick={onWrite}>
          편지 쓰기
        </button>
      </div>
    </div>
  )
}
