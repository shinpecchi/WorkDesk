import { describe, expect, it } from 'vitest'
import { currentVersion, emptyData, parseData, type WorkdeskData } from '../src/shared/data'

const sample = (): WorkdeskData => ({
  version: currentVersion,
  activities: [{ id: 'a1', name: '電子工作クラブ', lastUsedAt: '2026-12-26T09:00:00.000Z', ended: false }],
  projects: [{ id: 'p1', activityId: 'a1', name: '次回の資料作り', goal: '配れる形にする', nextStep: '表紙を作る', ended: false }],
  items: [
    {
      id: 'i1', kind: 'file', location: 'C:\\見本\\資料 1.docx', name: '資料 1.docx', activityId: 'a1', projectId: 'p1',
      place: 'desk', nextStep: '表紙を作る', mark: 'keep', reviewMonth: '2027-03', extendedCount: 0
    }
  ],
  logs: [],
  lastFolder: 'C:\\見本',
  quickLookPath: 'C:\\見本\\QuickLook.exe'
})

describe('保存データの形', () => {
  it('空のデータと見本を読める', () => {
    expect(parseData(emptyData())).toEqual({ ok: true, data: emptyData() })
    expect(parseData(sample())).toEqual({ ok: true, data: sample() })
  })

  const broken: [string, (data: any) => void][] = [
    ['版の番号がない', (d) => delete d.version],
    ['一覧がない', (d) => delete d.items],
    ['名前が文字ではない', (d) => (d.activities[0].name = 1)],
    ['知らない置き場所', (d) => (d.items[0].place = 'trash')],
    ['見直す年月の形が違う', (d) => (d.items[0].reviewMonth = '2027-13')],
    ['延ばした回数がマイナス', (d) => (d.items[0].extendedCount = -1)],
    ['日時の形が違う', (d) => (d.activities[0].lastUsedAt = 'きのう')],
    ['前回のフォルダが空の文字', (d) => (d.lastFolder = '')],
    ['QuickLookの場所が空の文字', (d) => (d.quickLookPath = '')],
    ['同じidが2つある', (d) => d.items.push(d.items[0])]
  ]
  it.each(broken)('壊れていると分かる: %s', (_, change) => {
    const data = sample()
    change(data)
    expect(parseData(data)).toEqual({ ok: false, reason: 'broken' })
  })

  it.each([null, [], 'text', 1])('形が違うものは壊れているとみなす: %j', (value) => {
    expect(parseData(value)).toEqual({ ok: false, reason: 'broken' })
  })

  it('新しいアプリで作ったデータは、壊れているものと区別する', () => {
    expect(parseData({ version: currentVersion + 1 })).toEqual({ ok: false, reason: 'tooNew' })
  })

  it('古い版のデータは、順番に新しい形へ直す', () => {
    const { logs: _, ...old } = sample()
    const steps = { [currentVersion - 1]: (d: Record<string, unknown>) => ({ ...d, logs: [] }) }
    expect(parseData({ ...old, version: currentVersion - 1 }, steps)).toEqual({ ok: true, data: sample() })
    expect(parseData({ ...old, version: currentVersion - 1 }, {})).toEqual({ ok: false, reason: 'broken' })
  })

  it('版1のデータは、前回のフォルダがないものとして読める', () => {
    const { lastFolder: _, ...old } = sample()
    expect(parseData({ ...old, version: 1 })).toEqual({ ok: true, data: { ...sample(), lastFolder: null, quickLookPath: null } })
  })
})
