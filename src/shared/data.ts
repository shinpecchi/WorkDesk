/** 保存データの形。部品どうしをつなぐ共通の約束（仕様書「7. データ」） */

/** 形を変えたら1つ増やし、upgradeSteps に直し方を足す */
export const currentVersion = 3

const kinds = ['file', 'url'] as const
const places = ['inbox', 'storage', 'desk', 'done'] as const
const marks = ['none', 'keep', 'delete'] as const

/** 活動：ずっと続くもの */
export interface Activity {
  id: string
  name: string
  /** 日時は 2026-12-26T09:00:00.000Z の形（世界標準時） */
  lastUsedAt: string
  ended: boolean
}

/** プロジェクト：終わりがあるもの */
export interface Project {
  id: string
  activityId: string
  name: string
  goal: string
  nextStep: string
  ended: boolean
}

/** ファイルかURL。中身は持たず、場所と情報だけを覚える */
export interface Item {
  id: string
  kind: (typeof kinds)[number]
  location: string
  name: string
  /** まだ分けていなければ null */
  activityId: string | null
  projectId: string | null
  place: (typeof places)[number]
  nextStep: string
  mark: (typeof marks)[number]
  /** 見直す年月（2027-03 の形）。期限なしは null */
  reviewMonth: string | null
  extendedCount: number
}

export type ItemState = Omit<Item, 'id'>

/** 記録。前後の状態を丸ごと残し、「1つ戻す」と、記録に出す名前の両方に使う */
export interface LogEntry {
  id: string
  itemId: string
  at: string
  action: string
  /** 初めて登録したときは null */
  before: ItemState | null
  after: ItemState
}

export interface WorkdeskData {
  version: typeof currentVersion
  activities: Activity[]
  projects: Project[]
  items: Item[]
  logs: LogEntry[]
  /** 前回開いたフォルダ。まだなければ null */
  lastFolder: string | null
  /** 自分で選んだ QuickLook.exe の場所。選んでいなければ null */
  quickLookPath: string | null
}

export const emptyData = (): WorkdeskData => ({ version: currentVersion, activities: [], projects: [], items: [], logs: [], lastFolder: null, quickLookPath: null })

type Fields = Record<string, unknown>
type Check = (value: unknown) => boolean
/** キーが「直す前の版の番号」、値が「次の版の形に直す処理」 */
export type UpgradeSteps = Record<number, (old: Fields) => Fields>

const upgradeSteps: UpgradeSteps = {
  1: (old) => ({ ...old, lastFolder: null }),
  2: (old) => ({ ...old, quickLookPath: null })
}

const text: Check = (v) => typeof v === 'string'
const id: Check = (v) => typeof v === 'string' && v !== ''
const flag: Check = (v) => typeof v === 'boolean'
const time: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) && !Number.isNaN(Date.parse(v))
const month: Check = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
const count: Check = (v) => Number.isInteger(v) && (v as number) >= 0
const oneOf = (list: readonly string[]): Check => (v) => typeof v === 'string' && list.includes(v)
const orNull = (check: Check): Check => (v) => v === null || check(v)
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const shape = <T>(checks: Record<keyof T, Check>): Check => (v) =>
  isObject(v) && Object.entries<Check>(checks).every(([key, check]) => check(v[key]))

const itemState: Record<keyof ItemState, Check> = {
  kind: oneOf(kinds),
  location: id,
  name: text,
  activityId: orNull(id),
  projectId: orNull(id),
  place: oneOf(places),
  nextStep: text,
  mark: oneOf(marks),
  reviewMonth: orNull(month),
  extendedCount: count
}

/** 全部が正しい形で、同じidが2つない */
const listOf = (check: Check): Check => (v) =>
  Array.isArray(v) && v.every(check) && new Set(v.map((entry: { id: string }) => entry.id)).size === v.length

const isData = shape<WorkdeskData>({
  version: (v) => v === currentVersion,
  activities: listOf(shape<Activity>({ id, name: text, lastUsedAt: time, ended: flag })),
  projects: listOf(shape<Project>({ id, activityId: id, name: text, goal: text, nextStep: text, ended: flag })),
  items: listOf(shape<Item>({ id, ...itemState })),
  logs: listOf(
    shape<LogEntry>({
      id,
      itemId: id,
      at: time,
      action: id,
      before: orNull(shape<ItemState>(itemState)),
      after: shape<ItemState>(itemState)
    })
  ),
  lastFolder: orNull(id),
  quickLookPath: orNull(id)
})

export type ParseResult = { ok: true; data: WorkdeskData } | { ok: false; reason: 'broken' | 'tooNew' }

/** 読み込んだものが正しい形か確かめる。古い版なら、今の形に直す */
export function parseData(raw: unknown, steps: UpgradeSteps = upgradeSteps): ParseResult {
  const broken = { ok: false, reason: 'broken' } as const
  if (!isObject(raw) || !count(raw['version'])) return broken
  let version = raw['version'] as number
  if (version > currentVersion) return { ok: false, reason: 'tooNew' }

  let data = raw
  for (; version < currentVersion; version++) {
    const step = steps[version]
    if (!step) return broken
    try {
      data = { ...step(data), version: version + 1 }
    } catch {
      return broken // 中身が壊れていて直せない
    }
  }
  return isData(data) ? { ok: true, data: data as unknown as WorkdeskData } : broken
}
