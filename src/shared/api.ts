/** 画面側から呼べる操作の一覧。ここにないことは、画面側からはできない。 */
export interface WorkdeskApi {
  getVersion(): Promise<string>
}

/** main側と画面側のやり取りに使う名前 */
export const channels = {
  getVersion: 'app:get-version'
} as const
