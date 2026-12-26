# Workdesk

必要なものだけを作業台に出して、作って、終わったら作業台を空にするアプリです。

今は**部品1（ファイル一覧）を作っている段階**です。フォルダを選ぶと、中のファイルが一覧で出ます。

**[Windows用アプリをダウンロード（ZIP、約160MB）](https://github.com/shinpecchi/WorkDesk/releases/latest/download/Workdesk-windows.zip)**　開き方は下の「[Windowsで使う](#windowsで使う)」にあります。

| 見るもの | 内容 |
| --- | --- |
| [仕様書](docs/spec.md) | 何を、どんな決まりで作るか |
| [テストケース](docs/test-cases.md) | 正しく動いているかの確かめ方 |
| [スマホ版のモックアップ](docs/mockups/mobile.html) | 使い心地を試すための見本 |
| [ファイル一覧の画面の案](docs/mockups/files.png) | 部品1の見た目（決定） |
| [配色の案](docs/mockups/color-gray.png) | グレーを基本にした案（確認待ち） |

## 進め方

1. Issueを上から順に1つ選ぶ
2. Claude Codeでこのリポジトリを開き、「Issue #2 を進めて」のようにと頼む
3. できたPull Requestを、書かれた手順で動かして確かめる（下の「試し方」を参照）
4. 問題がなければ取り込む（Merge）

## Windowsで使う

インストールはいりません。GitHubへのログインもいりません。

1. [Workdesk-windows.zip](https://github.com/shinpecchi/WorkDesk/releases/latest/download/Workdesk-windows.zip) をダウンロードする
2. ダウンロードしたZIPを右クリックし、「すべて展開」を選ぶ
3. 展開したフォルダの `Workdesk.exe` を開く

いつも一番新しい版が落ちてきます。前の版は[Releases](https://github.com/shinpecchi/WorkDesk/releases)に残っています。mainに取り込んでテストに合格するたびに、v1.0.0、v1.0.1のように番号が1つ増えます。

アプリは自動では新しくならないので、新しくするときはもう一度ダウンロードします。前のWorkdeskは、先に閉じてください。

- **必ずテスト専用のフォルダで試します**
- 「WindowsによってPCが保護されました」と出ることがあります。作った人を証明する署名がないためです。このリポジトリから自分でダウンロードしたものなら、「詳細情報」→「実行」で開けます
- 前回のフォルダなどの記録は、`%APPDATA%\workdesk` に残ります。展開したフォルダを捨てても、記録は消えません

## 試し方（取り込む前のアプリを受け取る）

Pull Requestを出すたびに、GitHubがアプリを作ります。GitHubへのログインが必要です。

1. Pull Requestの「Checks」タブを開き、左の「テスト」を選ぶ
2. 下の「Artifacts」（できたもの）にある `Workdesk-windows` を押して、ダウンロードする（14日で消えます）
3. あとは、上の「Windowsで使う」の2から同じです

## 動かし方（Docker）

パソコンにNode.jsや部品を入れずに動かせます。必要なのは [Docker Desktop](https://www.docker.com/products/docker-desktop/)（隔離された箱の中でプログラムを動かす道具）だけです。

1. Docker Desktopを起動する
2. このリポジトリのフォルダでターミナルを開き、`docker compose up --build` を実行する（最初の1回は、部品の取り込みに時間がかかります）
3. ブラウザで <http://localhost:6080/vnc.html?autoconnect=1&resize=scale> を開くと、Workdeskの画面が出る

| 命令 | すること |
| --- | --- |
| `docker compose up --build` | 画面を動かす（止めるときは Ctrl+C） |
| `docker compose run --rm --build test` | テストを全部動かす |
| `docker compose down --rmi local` | 箱と、その元になるデータを片付ける |

- コードは読むだけの設定です。`node_modules` などのファイルは、このフォルダにはできません
- 箱の中はLinuxです。Windowsのごみ箱や「いつものツールで開く」などは、上の「試し方」で確かめます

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
| `npm run pack` | そのまま開けるアプリを `release/Workdesk` に作る |
| `npm run icons` | `assets/icon` の絵（SVG）から、Windows用のアイコンを作り直す |

## ライセンス

MIT License（[LICENSE](LICENSE)）
