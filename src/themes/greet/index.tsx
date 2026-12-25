import { LockError, remaining, st, usePhases, useThemeStrings } from '../shared.tsx'
import { useLang, useStrings } from '../../i18n/index.ts'
import type { LockedProps, OpenProps, Theme } from '../types.ts'
import { Backdrop, BACKDROP_FILL } from './Backdrop.tsx'
import { BlessingsLocked, BlessingsOpen } from './Blessings.tsx'
import { strings } from './strings.ts'
import './greet.css'

// 좋은 하루 테마 (디자인: M-greeting, M-open). 영어판은 같은 구조의 "Blessings" 카드다(Blessings.tsx).
const FONT = "'Noto Sans KR',sans-serif"
const BRUSH = "'Nanum Brush Script',cursive"
const SCREEN = `box-sizing:border-box;${BACKDROP_FILL};color:#000000;font-family:${FONT};padding:26px 20px 24px;display:flex;flex-direction:column;gap:14px;position:relative;overflow:hidden`
const HALO2 = 'text-shadow:2px 0 #FFFFFF,-2px 0 #FFFFFF,0 2px #FFFFFF,0 -2px #FFFFFF,2px 2px #FFFFFF,-2px -2px #FFFFFF,2px -2px #FFFFFF,-2px 2px #FFFFFF'
const HALO3 = 'text-shadow:3px 0 #FFFFFF,-3px 0 #FFFFFF,0 3px #FFFFFF,0 -3px #FFFFFF,3px 3px #FFFFFF,-3px -3px #FFFFFF,3px -3px #FFFFFF,-3px 3px #FFFFFF'
const PRIMARY =
  'height:64px;border-radius:10px;background:#C4001A;border:3px solid #FFFFFF;box-shadow:0 4px 0 #7A0010;color:#FFFFFF;font-family:inherit;font-size:22px;font-weight:900;cursor:pointer'
const SECOND = `height:58px;border:3px solid #0A3FD6;border-radius:10px;background:#FFFFFF;color:#0A3FD6;font-family:${FONT};font-size:20px;font-weight:900;cursor:pointer`
const NOTICE = 'background:#FFF200;border:4px solid #E3001B;padding:12px 10px;text-align:center;font-size:19px;font-weight:900;line-height:1.5'

const To = ({ name }: { name: string }) => {
  const t = useThemeStrings(strings)
  return (
    <p className="tyl-keep" style={st(`margin:0;text-align:center;font-family:${BRUSH};font-size:44px;line-height:1.1;color:#C4004F;${HALO2};position:relative`)}>
      {t.to(name)}
    </p>
  )
}

const GREETING_COLORS = ['#E3001B', '#0A3FD6', '#0A7A2F']
const Greeting = () => {
  const t = useThemeStrings(strings)
  return (
    <>
      {t.greeting.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          <span style={{ color: GREETING_COLORS[i % GREETING_COLORS.length] }}>{line}</span>
        </span>
      ))}
    </>
  )
}
const GREETING = `text-align:center;font-family:${BRUSH};font-weight:400;font-size:92px;line-height:1;${HALO3},5px 6px 0 rgba(0,0,0,0.25)`

/** 화면 언어로 고른다: 한국어 "좋은 하루", 영어 "Blessings" */
function Locked(p: LockedProps) {
  return useLang() === 'en' ? <BlessingsLocked {...p} /> : <GreetLocked {...p} />
}

function Open(p: OpenProps) {
  return useLang() === 'en' ? <BlessingsOpen {...p} /> : <GreetOpen {...p} />
}

function GreetLocked(p: LockedProps) {
  const g = useStrings()
  const t = useThemeStrings(strings)
  const { letter } = p
  const notice = t.notice(letter.from, letter.unlockAt)
  return (
    <div className="tyl-screen greet-screen" style={st(`min-height:var(--screen-h, 100dvh);${SCREEN}`)}>
      <Backdrop variant="full" />
      <To name={letter.to} />

      <h1 style={st(`margin:0;position:relative;${GREETING}`)}>
        <Greeting />
      </h1>

      <div className="tyl-keep" style={st(`position:relative;${NOTICE};margin-top:6px`)}>
        {notice[0]}
        <br />
        {notice[1]}
      </div>

      <p style={st('margin:0;text-align:center;font-size:17px;font-weight:700;line-height:1.6;position:relative')}>
        {t.lines[0]}
        <br />
        {t.lines[1]}
      </p>

      <div style={st('flex-grow:1;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative')}>
        {p.status === 'error' ? (
          <div style={st('background:#FFFFFF;border:4px solid #E3001B;padding:12px;font-weight:700')}>
            <LockError {...p} />
          </div>
        ) : (
          <>
            <span style={st('font-size:18px;font-weight:700')}>{t.before}</span>
            <span style={st(`font-family:${BRUSH};font-size:76px;line-height:1;color:#E3001B;white-space:nowrap;${HALO3}`)}>{remaining(p, g)}</span>
          </>
        )}
      </div>

      {p.extra}
      <div style={st('display:flex;flex-direction:column;gap:10px;position:relative')}>
        <button type="button" style={st(PRIMARY)} onClick={p.onWrite} disabled={p.preview}>
          {t.writeOwn}
        </button>
        {p.onSaveCalendar && (
          <button type="button" style={st(SECOND)} onClick={p.onSaveCalendar} disabled={p.preview}>
            {t.save}
          </button>
        )}
      </div>
    </div>
  )
}

// 꽃잎이 떨어지고 편지가 나타난다 (M-open 스크립트의 값)
const STEPS = [
  ['closed', 0],
  ['open', 1200],
] as const
const PETAL_COLORS = ['#FF3B7F', '#FFFFFF', '#FFB7D2', '#B14DFF', '#FF6FA5', '#FFB300', '#E3001B']
const PETALS = Array.from({ length: 40 }, (_, i) => ({
  left: `${((i * 37) % 122) - 6}%`,
  delay: ((i * 53) % 220) / 100,
  dur: 2 + ((i * 29) % 100) / 100,
  size: 20 + ((i * 17) % 26),
  color: PETAL_COLORS[i % PETAL_COLORS.length],
}))

function GreetOpen({ letter, text, autoplay, reducedMotion, onReply, preview }: OpenProps) {
  const { phase, run, done, skip, replay } = usePhases(STEPS, autoplay, reducedMotion)
  const g = useStrings()
  const t = useThemeStrings(strings)
  const open = phase === 'open'
  return (
    <div className="tyl-screen greet-screen" style={st(`height:var(--screen-h, 100dvh);${SCREEN}`)}>
      <Backdrop variant="light" />
      <To name={letter.to} />

      <div style={st('flex-grow:1;min-height:0;position:relative')}>
        <div
          aria-hidden={open}
          style={{
            ...st('position:absolute;left:0;right:0;top:0;bottom:0;display:flex;flex-direction:column;gap:16px;justify-content:center;transition:opacity 0.6s,transform 0.6s;pointer-events:none'),
            opacity: open ? 0 : 1,
            transform: open ? 'scale(1.08)' : 'none',
          }}
        >
          <span style={st(GREETING)}>
            <Greeting />
          </span>
          <div className="tyl-keep" style={st(NOTICE)}>
            {t.finally(letter.unlockAt, letter.createdAt)}
          </div>
        </div>

        <div
          aria-hidden={!open}
          style={{
            ...st('position:absolute;left:0;right:0;top:0;bottom:0;display:flex;flex-direction:column;overflow-y:auto;transition:opacity 0.8s ease 0.5s,transform 0.8s ease 0.5s'),
            opacity: open ? 1 : 0,
            transform: open ? 'none' : 'translateY(16px)',
            pointerEvents: open ? 'auto' : 'none',
          }}
        >
          <div style={st('margin:auto 0;display:flex;flex-direction:column;gap:12px;padding:4px 0')}>
            <h1 style={st(`margin:0;text-align:center;font-family:${BRUSH};font-weight:400;font-size:54px;line-height:1.05;color:#E3001B;${HALO3}`)}>{t.opened}</h1>
            <div style={st('background:#FFFFFF;border:4px solid #E3001B;padding:16px 16px 12px;display:flex;flex-direction:column;gap:8px')}>
              <p className="tyl-text" style={st('margin:0;font-size:18px;font-weight:700;line-height:1.75')}>
                {text}
              </p>
              <span className="tyl-keep" style={st(`text-align:right;font-family:${BRUSH};font-size:36px;line-height:1;color:#0A3FD6`)}>
                {t.signed(letter.from)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div style={st('display:flex;flex-direction:column;gap:10px;position:relative')}>
        <button type="button" style={st(PRIMARY)} onClick={onReply} disabled={preview}>
          {t.reply}
        </button>
        <button type="button" style={st(SECOND)} onClick={done ? replay : skip}>
          {done ? g.locked.replay : g.locked.showAll}
        </button>
      </div>

      {/* 꽃잎은 연출을 재생할 때만 날린다. */}
      {open &&
        run > 0 &&
        PETALS.map((petal, i) => (
          <svg
            key={`${run}-${i}`}
            aria-hidden="true"
            width={petal.size}
            height={petal.size}
            viewBox="-20 -50 40 52"
            style={{ ...st('position:absolute;top:-70px;pointer-events:none'), left: petal.left, color: petal.color, animation: `mFall ${petal.dur}s ease-in ${petal.delay}s both` }}
          >
            <path d="M0 0 C-15 -9 -19 -34 -7 -47 C-4 -44 -2 -43 0 -41 C3 -44 5 -45 8 -47 C19 -33 14 -10 0 0 Z" fill="currentColor" />
          </svg>
        ))}
    </div>
  )
}

export const greet: Theme = {
  id: 'greet',
  code: 10,
  name: { ko: '좋은 하루', en: 'Blessings' },
  tints: null,
  fonts: { ko: ['Nanum+Brush+Script', 'Noto+Sans+KR:wght@500;700;900'], en: ['Pacifico', 'Nunito:wght@700;800;900'] },
  tile: { bg: 'linear-gradient(180deg,#58B8FF,#FFD9EC)', markBg: '#E3001B', markW: '44px', markH: '14px', markRadius: '2px' },
  preview: { bg: 'linear-gradient(180deg,#58B8FF,#FFD9EC)', fg: '#000000', font: BRUSH, bubbleBg: '#FFF200', bubbleFg: '#C4001A', radius: '0', pad: '8px 12px', size: '28px' },
  Locked,
  Open,
}
