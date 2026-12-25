import { useEffect, useState } from 'react'
import { daysBetween, longDate } from '../../../src/lib/date.ts'
import s from '../../../src/screens/screens.module.css'
import { BannerAd } from '../ads.tsx'
import { listLetters, type SavedLetter } from '../letters.ts'
import { cancelReminder, canRemind, remindMessage, requestReminder, useToast } from '../remind.tsx'
import t2 from '../toss.module.css'

/** 편지함. 이 기기에 저장한 받은 편지·보낸 편지. 잠긴 편지는 여는 날이 가까운 순, 열린 편지는 최근 순. */
export function Inbox({ onOpen, onWrite }: { onOpen: (letter: SavedLetter) => void; onWrite: () => void }) {
  const [letters, setLetters] = useState<SavedLetter[] | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [toast, show] = useToast()

  useEffect(() => {
    void listLetters().then((all) => setLetters([...all]))
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const refresh = async () => setLetters([...(await listLetters())])

  async function toggle(letter: SavedLetter) {
    if (letter.remind) {
      show((await cancelReminder(letter)) ? '알림을 껐어요' : '알림을 끄지 못했어요. 잠시 뒤 다시 시도해 주세요')
    } else {
      show(remindMessage(await requestReminder(letter), new Date(letter.unlockAt)))
    }
    await refresh()
  }

  const locked = (letters ?? []).filter((l) => l.unlockAt > now).sort((a, b) => a.unlockAt - b.unlockAt)
  const opened = (letters ?? []).filter((l) => l.unlockAt <= now).sort((a, b) => b.unlockAt - a.unlockAt)

  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.title}>편지함</h1>
        <p className={s.lead}>토스에서 열어 본 편지와 보낸 편지가 이 기기에 모여요. 편지 내용은 서버에 저장되지 않아요.</p>
      </div>

      {letters && letters.length === 0 && <p className={t2.empty}>아직 편지가 없어요. 받은 편지 링크를 토스에서 열면 여기에 모여요.</p>}

      {locked.length > 0 && (
        <section className={t2.section}>
          <h2 className={t2.sectionTitle}>열리기를 기다리는 편지</h2>
          <ul className={t2.list}>
            {locked.map((l) => (
              <li key={l.id} className={t2.item}>
                <button type="button" className={t2.itemMain} onClick={() => onOpen(l)}>
                  <span className={t2.itemTitle}>{titleOf(l)}</span>
                  <span className={t2.itemSub}>
                    {longDate(new Date(l.unlockAt))}에 열려요 · {dday(l.unlockAt, now)}
                  </span>
                </button>
                {(canRemind(l.unlockAt, now) || l.remind) && (
                  <button type="button" className={t2.chip} data-on={l.remind || undefined} onClick={() => void toggle(l)}>
                    {l.remind ? '알림 끄기' : '알림 받기'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {opened.length > 0 && (
        <section className={t2.section}>
          <h2 className={t2.sectionTitle}>열린 편지</h2>
          <ul className={t2.list}>
            {opened.map((l) => (
              <li key={l.id} className={t2.item}>
                <button type="button" className={t2.itemMain} onClick={() => onOpen(l)}>
                  <span className={t2.itemTitle}>{titleOf(l)}</span>
                  <span className={t2.itemSub}>{longDate(new Date(l.unlockAt))}에 열렸어요</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={s.bottom}>
        <button type="button" className={s.primary} onClick={onWrite}>
          편지 쓰기
        </button>
        <BannerAd className={t2.banner} />
      </div>
      {toast}
    </div>
  )
}

function titleOf(l: SavedLetter): string {
  if (l.kind === 'sent') return l.to ? `${l.to}에게 보낸 편지` : '보낸 편지'
  return l.from ? `${l.from}의 편지` : '받은 편지'
}

function dday(unlockAt: number, now: number): string {
  const days = daysBetween(new Date(now), new Date(unlockAt))
  return days <= 0 ? '오늘' : `D-${days}`
}
