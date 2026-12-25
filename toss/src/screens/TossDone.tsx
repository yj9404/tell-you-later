import { useCallback, useEffect, useState } from 'react'
import { getAppsInTossGlobals, Share } from '@apps-in-toss/web-framework'
import { useStrings } from '../../../src/i18n/index.ts'
import { FullPreview } from '../../../src/screens/Preview.tsx'
import type { Created } from '../../../src/screens/Write.tsx'
import s from '../../../src/screens/screens.module.css'
import { BannerAd } from '../ads.tsx'
import { keepLetter, type SavedLetter } from '../letters.ts'
import { canRemind, remindMessage, requestReminder, useToast } from '../remind.tsx'
import { letterDeepLink, testLetterDeepLink } from '../router.ts'
import t2 from '../toss.module.css'

// 공유 미리보기 이미지. 웹판이 테마별로 만들어 둔 이미지를 쓴다(이미지 주소일 뿐, 웹판으로 보내는 링크가 아니다).
const OG_BASE = 'https://tell-you-later.0jin.app/og'
// 테스트 번들(npm run build:qa)은 출시 전이라 intoss:// 링크가 열리지 않는다. 테스트 스킴 링크를 보낸다.
const QA = import.meta.env.MODE === 'qa'

function deploymentId(): string {
  try {
    return getAppsInTossGlobals().deploymentId
  } catch {
    return ''
  }
}

/** 링크 완성 화면(미니앱). 토스 공유 링크로 보내고, 보낸 편지는 편지함에 남긴다. */
export function TossDone({ created, onPreview, onNew, onInbox }: { created: Created; onPreview: () => void; onNew: () => void; onInbox: () => void }) {
  const t = useStrings()
  const [saved, setSaved] = useState<SavedLetter | null>(null)
  const [sharing, setSharing] = useState(false)
  const [watching, setWatching] = useState(false)
  const stopWatching = useCallback(() => setWatching(false), [])
  const [toast, show] = useToast()

  // 보낸 편지도 편지함에 둔다. 링크는 이 기기에만 저장된다.
  useEffect(() => {
    void keepLetter(created.fragment, 'sent').then(setSaved)
  }, [created.fragment])

  async function share() {
    if (sharing) return
    setSharing(true)
    try {
      const path = QA ? testLetterDeepLink(deploymentId(), created.fragment) : letterDeepLink(created.fragment)
      let link: string
      try {
        link = await Share.createLink({ path, ogImageUrl: `${OG_BASE}/${created.draft.themeId}.png` })
      } catch (err) {
        // 테스트 스킴은 공유 링크로 못 바꿀 수 있다. 그때는 스킴 주소를 그대로 보낸다(테스트 번들만).
        if (!QA) throw err
        link = path
      }
      await Share.sendMessage({ message: `${t.shareText(created.draft.to, created.unlockAt, new Date())}\n${link}` })
    } catch (err) {
      // 사용자가 공유 시트를 닫은 경우도 여기로 온다.
      console.warn('공유 실패', err)
    } finally {
      setSharing(false)
    }
  }

  async function remind() {
    if (!saved) return
    const r = await requestReminder(saved)
    if (r === 'ok') setSaved({ ...saved, remind: true })
    show(remindMessage(r, created.unlockAt))
  }

  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.title}>
          잠갔어요.
          <br />
          이제 편지를 보내세요
        </h1>
        <p className={s.lead}>{t.done.lead(created.unlockAt)}</p>
      </div>

      <div className={s.group10}>
        <button type="button" className={s.primary} onClick={share} disabled={sharing}>
          편지 보내기
        </button>
        <button type="button" className={s.secondary} onClick={(e) => (e.currentTarget.focus(), setWatching(true))}>
          {t.done.watch}
        </button>
        <span className={s.noteCenter}>{t.done.watchNote}</span>
      </div>

      <div className={s.group10}>
        {(saved?.remind || canRemind(created.unlockAt)) && (
          <button type="button" className={s.secondary} onClick={remind} disabled={!saved || saved.remind}>
            {saved?.remind ? '열리는 날 알림을 받아요' : '열리는 날 나도 알림 받기'}
          </button>
        )}
        <button type="button" className={s.secondary} onClick={onPreview}>
          {t.done.view}
        </button>
      </div>

      <div className={s.bottom}>
        <span className={s.noteCenter}>
          편지 내용은 서버에 저장되지 않아요.
          <br />
          보낸 편지는 편지함에서 다시 볼 수 있어요.
        </span>
        <div className={t2.links}>
          <button type="button" className={s.textButton} onClick={onInbox}>
            편지함
          </button>
          <button type="button" className={s.textButton} onClick={onNew}>
            {t.done.again}
          </button>
        </div>
        <BannerAd className={t2.banner} />
      </div>

      {watching && <FullPreview draft={created.draft} start="after" onClose={stopWatching} />}
      {toast}
    </div>
  )
}
