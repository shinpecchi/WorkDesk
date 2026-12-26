/**
 * 次に公開する版の番号を出す。今あるタグの一覧（git ls-remote --tags）を受け取る。
 * 最初は 1.0.0。そのあとは、いちばん新しい番号の最後を1つ増やす
 */
import { pathToFileURL } from 'node:url'

export function nextVersion(tags) {
  const versions = [...tags.matchAll(/refs\/tags\/v(\d+)\.(\d+)\.(\d+)$/gm)].map((found) => found.slice(1).map(Number))
  const latest = versions.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).at(-1)
  return latest ? `${latest[0]}.${latest[1]}.${latest[2] + 1}` : '1.0.0'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let tags = ''
  for await (const part of process.stdin) tags += part
  console.log(nextVersion(tags))
}
