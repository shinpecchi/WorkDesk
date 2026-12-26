import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  // GitHubでは、失敗した理由をプルリクの画面にも出す
  reporter: process.env['GITHUB_ACTIONS'] ? [['list'], ['github']] : 'list'
})
