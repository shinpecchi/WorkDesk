import type { ListEvent, Preview, QuickLookResult, QuickLookState } from './files'

/**
 * 起動したときの保存データの様子。
 * recovered: 1つ前の版で起動した / broken: 両方壊れていたので空で始めた
 * tooNew: 新しいWorkdeskのデータ / unreadable: 読めなかった（この2つは書き込みを止める）
 */
export type StoreNotice = 'none' | 'recovered' | 'broken' | 'tooNew' | 'unreadable'

/** 画面側から呼べる操作の一覧。ここにないことは、画面側からはできない。 */
export interface WorkdeskApi {
  getStoreNotice(): Promise<StoreNotice>
  /** 前回のフォルダの一覧を始める。前回のフォルダがなければ false */
  openLastFolder(): Promise<boolean>
  /** フォルダを選ぶ窓を出し、選ばれたら一覧を始める。やめたら何もしない */
  chooseFolder(): Promise<void>
  /** 今のフォルダを読み直す */
  reloadFolder(): Promise<void>
  /** 一覧の知らせを受け取る。戻り値を呼ぶと、受け取りをやめる */
  onList(listener: (event: ListEvent) => void): () => void
  /** 一覧にあるファイル1つの中身を読む */
  preview(path: string): Promise<Preview>
  /** QuickLook（中身を大きく見せる別のアプリ）を使えるか */
  quickLookState(): Promise<QuickLookState>
  /** 一覧にあるファイル1つをQuickLookで開く。もう一度呼ぶと閉じる */
  openQuickLook(path: string): Promise<QuickLookResult>
  /** QuickLook.exe を選ぶ窓を出し、選ばれたら場所を覚える */
  chooseQuickLook(): Promise<QuickLookState>
}

/** main側と画面側のやり取りに使う名前 */
export const channels = {
  getStoreNotice: 'store:get-notice',
  openLastFolder: 'files:open-last',
  chooseFolder: 'files:choose',
  reloadFolder: 'files:reload',
  list: 'files:list',
  preview: 'files:preview',
  quickLookState: 'quicklook:state',
  openQuickLook: 'quicklook:open',
  chooseQuickLook: 'quicklook:choose'
} as const
