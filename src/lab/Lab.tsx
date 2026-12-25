import { useEffect, useMemo, useState } from 'react'
import { LangContext } from '../i18n/index.ts'
import { DEFAULT_PLATFORM, PlatformContext, type Platform } from '../platform.ts'
import { loadFonts } from '../lib/fonts.ts'
import { THEMES, themeFonts } from '../themes/registry.ts'
import type { LetterInfo } from '../themes/types.ts'
import { WaitGame } from '../games/games.tsx'

// 미니게임 시험장(/games/). 테마를 바꿔 가며 잠김 화면과 그 테마의 미니게임을 본다.
// 실제 편지 없이 가짜 편지 정보로 그린다. 기록은 'lab' 편지 하나에 쌓인다.

const noop = () => {}
const UID = 'lab'

// ?bare=1: 테마 칩을 숨기고 토스판 문구로 그린다(스토어 스크린샷용).
const BARE = new URLSearchParams(location.search).has('bare')
const BARE_PLATFORM: Platform = {
  ...DEFAULT_PLATFORM,
  strings: (s) => ({ ...s, calendar: { ...s.calendar, save: '열리는 날 알림 받기' } }),
}

const initial = () => {
  const t = new URLSearchParams(location.search).get('t')
  return THEMES.some((x) => x.id === t) ? t! : THEMES[0].id
}

export function Lab() {
  const [themeId, setThemeId] = useState(initial)
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0]
  const [now, setNow] = useState(() => Date.now())
  const [createdAt] = useState(() => new Date())
  const [unlockAt] = useState(() => new Date(Date.now() + 3 * 86_400_000 + 5 * 3_600_000))

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => loadFonts(['Noto+Sans+KR:wght@400;700;900', ...themeFonts(theme, 'ko')]), [theme])

  const letter = useMemo<LetterInfo>(
    () => ({ to: '민지', from: '준호', tint: theme.tints ? theme.tints[0].hex : null, createdAt, unlockAt }),
    [theme, createdAt, unlockAt],
  )

  const choose = (id: string) => {
    setThemeId(id)
    history.replaceState(null, '', `?t=${id}`)
    window.scrollTo(0, 0)
  }
  const reset = () => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('tyl.g.')) localStorage.removeItem(key)
    location.reload()
  }

  return (
    <LangContext.Provider value="ko">
      <PlatformContext.Provider value={BARE ? BARE_PLATFORM : DEFAULT_PLATFORM}>
      {!BARE && <div style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '10px 12px', background: '#191f28', position: 'sticky', top: 0, zIndex: 50 }}>
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => choose(t.id)}
            style={{ flexShrink: 0, height: 32, padding: '0 12px', border: 0, borderRadius: 16, fontFamily: 'inherit', fontSize: 13, fontWeight: 700, background: t.id === themeId ? '#ffffff' : '#333d4b', color: t.id === themeId ? '#191f28' : '#ffffff' }}
          >
            {t.name.ko}
          </button>
        ))}
        <button type="button" onClick={reset} style={{ flexShrink: 0, height: 32, padding: '0 12px', border: '1px solid #6b7684', borderRadius: 16, background: 'transparent', color: '#d1d6db', fontFamily: 'inherit', fontSize: 13 }}>
          기록 지우기
        </button>
      </div>}
      <theme.Locked key={theme.id} letter={letter} now={now} status="waiting" onRetry={noop} onSaveCalendar={noop} onWrite={noop} extra={<WaitGame key={theme.id} themeId={theme.id} uid={UID} />} />
      </PlatformContext.Provider>
    </LangContext.Provider>
  )
}
