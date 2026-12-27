import { randomUUID } from 'node:crypto'
import type { Item } from '../shared/data'
import type { AddUrlResult, UrlEntry } from '../shared/urls'
import { errorCode } from './errorCode'
import type { Store } from './store'

/** https と http だけを通し、書き方をそろえる。それ以外は null */
function webUrl(text: string): string | null {
  const url = URL.canParse(text) ? new URL(text) : null
  return url && ['https:', 'http:'].includes(url.protocol) ? url.href : null
}

const isUrl = (item: Item) => item.kind === 'url'

export function createUrls(store: Store, openExternal: (url: string) => Promise<void>) {
  const failed = (error: unknown) => console.error('登録したURLを保存できませんでした', errorCode(error))

  return {
    list: (): UrlEntry[] => store.data.items.filter(isUrl).map(({ id, name, location }) => ({ id, name, url: location })),

    async add(text: string, name: string): Promise<AddUrlResult> {
      const url = webUrl(text.trim())
      if (url === null) return 'invalid'
      let result: AddUrlResult = 'added'
      try {
        await store.update((data) => {
          // 続けて2回押されても2つにならないよう、保存する順番が来てから調べる
          if (data.items.some((item) => isUrl(item) && item.location === url)) {
            result = 'duplicate'
            return data
          }
          const item: Item = {
            id: randomUUID(),
            kind: 'url',
            location: url,
            name: name.trim() || url,
            activityId: null,
            projectId: null,
            place: 'inbox',
            nextStep: '',
            mark: 'none',
            reviewMonth: null,
            extendedCount: 0
          }
          return { ...data, items: [...data.items, item] }
        })
        return result
      } catch (error) {
        failed(error)
        return 'failed'
      }
    },

    async open(id: string): Promise<boolean> {
      const item = store.data.items.find((one) => isUrl(one) && one.id === id)
      const url = item ? webUrl(item.location) : null
      if (url === null) return false
      return openExternal(url).then(() => true, () => false)
    },

    /** Workdeskが忘れるだけ。ページには何もしない */
    async remove(id: string): Promise<boolean> {
      try {
        await store.update((data) => ({ ...data, items: data.items.filter((item) => !(isUrl(item) && item.id === id)) }))
        return true
      } catch (error) {
        failed(error)
        return false
      }
    }
  }
}
