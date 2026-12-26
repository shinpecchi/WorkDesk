import { expect, it } from 'vitest'
import { nextVersion } from '../scripts/next-version.mjs'

const tags = (...names: string[]) => names.map((name) => `58c0955a\trefs/tags/${name}`).join('\n')

it.each([
  ['まだ番号がなければ、1.0.0から始める', tags('windows'), '1.0.0'],
  ['タグが1つもない', '', '1.0.0'],
  ['最後の数字を1つ増やす', tags('v1.0.0', 'windows'), '1.0.1'],
  ['9の次は10。文字の順では比べない', tags('v1.0.10', 'v1.0.9', 'v1.0.2'), '1.0.11'],
  ['自分で 1.1.0 を作ったら、その続きから', tags('v1.0.12', 'v1.1.0'), '1.1.1'],
  ['形の違うタグは数えない', tags('v2', 'v9.0.0-test', 'v1.0.0'), '1.0.1']
])('%s', (_, list, version) => expect(nextVersion(list)).toBe(version))
