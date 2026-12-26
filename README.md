# Workdesk

必要なものだけを作業台に出して、作って、終わったら作業台を空にするアプリです。

今は**設計が終わり、これから作り始める段階**です。まだ動くアプリは入っていません。

| 見るもの | 内容 |
| --- | --- |
| [仕様書](docs/spec.md) | 何を、どんな決まりで作るか |
| [テストケース](docs/test-cases.md) | 正しく動いているかの確かめ方 |
| [スマホ版のモックアップ](docs/mockups/mobile.html) | 使い心地を試すための見本 |
| [配色の案](docs/mockups/color-gray.png) | グレーを基本にした案（確認待ち） |

## 進め方

1. Issueを上から順に1つ選ぶ
2. Claude Codeでこのリポジトリを開き、「Issue #1 を進めて」と頼む
3. できたPull Requestを、書かれた手順で動かして確かめる
4. 問題がなければ取り込む（Merge）

## 動かし方（Windows）

[Node.js](https://nodejs.org/ja)（プログラムを動かす土台）のLTS版、24以上が必要です。

1. このリポジトリをパソコンに取り込む
2. そのフォルダでターミナルを開き、`npm install` を実行する（最初の1回だけ。数百MB使います）
3. `npm run dev` を実行すると、Workdeskの画面が開く

| 命令 | すること |
| --- | --- |
| `npm run dev` | 開発しながら動かす |
| `npm run check` | 型の確認と自動テスト |
| `npm run test:app` | 実際に画面を開くテスト |

## ライセンス

MIT License（[LICENSE](LICENSE)）
