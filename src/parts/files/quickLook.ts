import { useEffect, useState } from 'react'
import type { QuickLookResult, QuickLookState } from '../../shared/files'

const problems: Record<Exclude<QuickLookResult, 'opened'>, string> = {
  notFound: 'QuickLookが見つかりません。',
  missing: 'ファイルが見つかりません。名前が変わったか、消された可能性があります。',
  failed: 'QuickLookを開けませんでした。'
}

export interface QuickLook {
  state: QuickLookState
  /** 開けなかった理由。どのファイルのことかも覚えておく */
  problem: { path: string; text: string } | null
  open(path: string): void
  choose(): void
}

export function useQuickLook(): QuickLook {
  const [state, setState] = useState<QuickLookState>('unavailable')
  const [problem, setProblem] = useState<QuickLook['problem']>(null)

  useEffect(() => {
    void window.workdesk.quickLookState().then(setState)
  }, [])

  return {
    state,
    problem,
    open: (path) => {
      if (state !== 'ready') return
      setProblem(null)
      void window.workdesk
        .openQuickLook(path)
        .catch((): QuickLookResult => 'failed')
        .then((result) => {
          if (result !== 'opened') setProblem({ path, text: problems[result] })
          if (result === 'notFound') setState('notFound')
        })
    },
    choose: () => void window.workdesk.chooseQuickLook().then(setState)
  }
}
