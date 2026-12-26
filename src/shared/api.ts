/**
 * 起動したときの保存データの様子。
 * recovered: 1つ前の版で起動した / broken: 両方壊れていたので空で始めた
 * tooNew: 新しいWorkdeskのデータ / unreadable: 読めなかった（この2つは書き込みを止める）
 */
export type StoreNotice = 'none' | 'recovered' | 'broken' | 'tooNew' | 'unreadable'

/** 画面側から呼べる操作の一覧。ここにないことは、画面側からはできない。 */
export interface WorkdeskApi {
  getVersion(): Promise<string>
  getStoreNotice(): Promise<StoreNotice>
}

/** main側と画面側のやり取りに使う名前 */
export const channels = {
  getVersion: 'app:get-version',
  getStoreNotice: 'store:get-notice'
} as const
