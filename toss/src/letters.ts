import { Storage } from '@apps-in-toss/web-framework'
import { decodeLink } from '../../src/lib/codec.ts'
import { timeForRound } from '../../src/lib/drand.ts'

// 편지함. 받은 편지와 보낸 편지의 링크를 이 기기에만 저장한다(서버로 보내지 않는다).
// 토스 앱 저장소(Storage)를 쓰고, 앱인토스 밖(브라우저 개발 화면)이면 localStorage를 쓴다.
// 알림을 누르면 intoss://tell-you-later/inbox?id=… 로 들어와 여기서 id로 링크를 찾는다.

export type LetterKind = 'received' | 'sent'

export interface SavedLetter {
  /** 기기에서 만든 무작위 id. 알림 서버에는 이 값과 여는 시각만 간다 */
  id: string
  fragment: string
  kind: LetterKind
  to: string
  from: string
  /** 여는 시각(ms) */
  unlockAt: number
  savedAt: number
  /** 토스 알림을 신청했는지 */
  remind: boolean
}

const KEY = 'letters-v1'
const MAX = 200

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4)
}

async function readRaw(): Promise<string | null> {
  try {
    return await Storage.getItem(KEY)
  } catch {
    try {
      return localStorage.getItem(KEY)
    } catch {
      return null
    }
  }
}

async function writeRaw(value: string): Promise<void> {
  try {
    await Storage.setItem(KEY, value)
  } catch {
    try {
      localStorage.setItem(KEY, value)
    } catch {
      // 저장하지 못하면 이번 실행 동안만 메모리에 둔다.
    }
  }
}

let memory: SavedLetter[] | null = null

function isSaved(v: unknown): v is SavedLetter {
  const x = v as SavedLetter
  return !!x && typeof x.id === 'string' && typeof x.fragment === 'string' && typeof x.unlockAt === 'number'
}

export async function listLetters(): Promise<SavedLetter[]> {
  if (memory) return memory
  try {
    const parsed: unknown = JSON.parse((await readRaw()) ?? '[]')
    memory = Array.isArray(parsed) ? parsed.filter(isSaved) : []
  } catch {
    memory = []
  }
  return memory
}

async function save(next: SavedLetter[]): Promise<void> {
  memory = next.slice(0, MAX)
  await writeRaw(JSON.stringify(memory))
}

export async function findLetter(id: string): Promise<SavedLetter | null> {
  return (await listLetters()).find((l) => l.id === id) ?? null
}

/**
 * 편지를 편지함에 넣는다. 같은 링크가 이미 있으면 그것을 돌려준다(받은 편지를 보낸 편지로 바꾸지 않는다).
 * 링크가 깨졌으면 null.
 */
export async function keepLetter(fragment: string, kind: LetterKind): Promise<SavedLetter | null> {
  let letter
  try {
    letter = decodeLink(fragment)
  } catch {
    return null
  }
  const all = await listLetters()
  const found = all.find((l) => l.fragment === fragment)
  if (found) return found
  const item: SavedLetter = {
    id: newId(),
    fragment,
    kind,
    to: letter.to,
    from: letter.from,
    unlockAt: timeForRound(letter.round),
    savedAt: Date.now(),
    remind: false,
  }
  await save([item, ...all])
  return item
}

export async function markRemind(id: string, remind: boolean): Promise<void> {
  const all = await listLetters()
  await save(all.map((l) => (l.id === id ? { ...l, remind } : l)))
}

export async function removeLetter(id: string): Promise<void> {
  await save((await listLetters()).filter((l) => l.id !== id))
}
