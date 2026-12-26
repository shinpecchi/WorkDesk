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
