/** 読み書きに失敗した理由の記号（ENOENT: 見つからない、など）。なければ空の文字 */
export const errorCode = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? ''
