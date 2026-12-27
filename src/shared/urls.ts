/** 登録したURL1つ分 */
export interface UrlEntry {
  id: string
  name: string
  url: string
}

/** invalid: https と http 以外 / duplicate: もう登録してある / failed: 保存できなかった */
export type AddUrlResult = 'added' | 'invalid' | 'duplicate' | 'failed'
