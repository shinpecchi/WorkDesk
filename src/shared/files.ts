/** 一覧に出すファイル1つ分。中身は持たない */
export interface FileEntry {
  path: string
  name: string
  /** 選んだフォルダから見た場所。すぐ下にあれば空の文字 */
  folder: string
  size: number
  /** 更新日時（1970年からのミリ秒） */
  modifiedAt: number
}

/**
 * 一覧を作り終えたときの結果。
 * done: 終わった（skipped は、読めずに飛ばした場所） / missing: フォルダが見つからない
 * unreadable: フォルダを読めない / stopped: 途中でやめた
 */
export type ScanResult =
  | { state: 'done'; count: number; skipped: string[] }
  | { state: 'missing' | 'unreadable' | 'stopped' }

/** main側から画面側へ、順に届く知らせ。start が届いたら、前の一覧は捨てる */
export type ListEvent =
  | { type: 'start'; folder: string }
  | { type: 'files'; files: FileEntry[] }
  | { type: 'end'; result: ScanResult }

/**
 * 選んだファイルの中身。
 * unsupported: 出せない種類 / missing: 見つからない / unreadable: 読めない（許可がない、ネットにつながらないなど）
 */
export type Preview =
  | { kind: 'text'; text: string; truncated: boolean }
  | { kind: 'image' | 'pdf'; url: string }
  | { kind: 'unsupported' | 'missing' | 'unreadable' }

/** 画像とPDFを、画面が読むときの行き先の種類。index.html の決まり（CSP）と合わせる */
export const previewScheme = 'workdesk-file'

/** いつものツールで開いた結果。confirm: 開くと動き出す種類なので、まだ開いていない / missing: ファイルがない */
export type OpenResult = 'opened' | 'confirm' | 'missing' | 'failed'

/** ready: 使える / notFound: 見つからない / unavailable: Windows以外なので使えない */
export type QuickLookState = 'ready' | 'notFound' | 'unavailable'
/** notFound: QuickLookがない / missing: ファイルがない */
export type QuickLookResult = 'opened' | 'notFound' | 'missing' | 'failed'
