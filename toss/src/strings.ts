import type { Lang } from '../../src/i18n/lang.ts'
import type { Strings } from '../../src/i18n/ko.ts'
import { PUSH_READY } from './remind.tsx'
import wordmark from './wordmark.svg'

// 미니앱에서만 바꾸는 문구. 편지는 토스 공유로 보내고, 캘린더 대신 토스 알림을 쓴다.
export function tossStrings(s: Strings, _lang: Lang): Strings {
  return {
    ...s,
    wordmark: { ...s.wordmark, src: wordmark },
    lockError: '편지를 잠그지 못했어요. 다시 시도해 주세요.',
    openError: { ...s.openError, unsupported: '이 기기에서는 편지를 풀 수 없어요. 토스 앱을 업데이트해 주세요.' },
    write: {
      ...s.write,
      lead: '완성된 편지를 보내면, 그날 전에는 누구도 열 수 없어요.',
      teaserTitle: '편지를 열면 바로 보이는 문장',
      submit: '잠그고 편지 만들기',
      bottomNote: '편지 내용은 서버에 저장되지 않아요. 보낸 편지는 이 기기의 편지함에 남아요.',
    },
    broken: {
      ...s.broken,
      lead: '링크가 중간에 잘렸거나 일부가 바뀐 것 같아요. 편지는 링크 안에만 들어 있어서 여기서 되살릴 수 없어요. 보낸 사람에게 다시 받아 주세요.',
    },
    calendar: { ...s.calendar, save: PUSH_READY ? '열리는 날 알림 받기' : '편지함에 담기' },
  }
}
