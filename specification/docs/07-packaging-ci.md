# 07 パッケージ構成・ビルド・CI

## プロジェクトの配置

| パス | 内容 |
| --- | --- |
| `src/index.ts` | `export { fastUUID } from './generator.js';` の公開入口 |
| `src/generator.ts` | approvedの実装をコピーした生成処理とprivate状態 |
| `dist/index.js`, `dist/index.d.ts` | 配布入口と型定義 |
| `dist/generator.js`, `dist/generator.d.ts` | 公開入口が参照する内部モジュール |
| `test/*.test.mjs`, `test/fixtures/` | ビルド済みコードを使うnode:testと隔離fixture |
| `test-types/*.ts` | 肯定・否定の型テスト |
| `scripts/*.mjs` | clean、approved検査、テスト実行、tarball検査等 |
| `bench/*.mjs` | ベンチ親・子プロセス、比較adapter、集計 |
| `specification/` | この仕様パックの変更しないコピー |
| `artifacts/` | ログ、tarball、性能の生データ（npm配布に含めない） |
| `IMPLEMENTATION_REPORT.md` | 要件・テスト・ゲートの証拠 |

`src/generator.ts` は最初にapprovedの内容をそのままコピーする。TypeScriptのコンパイル後に同じJavaScriptになる変更だけを許可する。`specification/approved/fast-uuid.ts` を変更して比較検査をすり抜けてはいけない。

## 配布契約

- ESMのみ。`type: module` とrootの `exports.types` / `exports.import` を使う。types条件を先に置く。
- 余分なdefault export、`./internal`、`./generator`、テスト用サブパスを追加しない。
- `dist/generator.js` がtarballに入るのは入口が参照するためであり、公開subpath APIを意味しない。exportsは秘匿機構ではない。
- 配布するのはコンパイル済みJavaScriptと.d.ts。NodeのTS型除去やtsx/ts-nodeを利用者に要求しない。
- 対応範囲は `^22.24.0 || ^24.24.0 || ^26.15.0`。偶数LTSだけを対象にするのはこの仕様上の選択で、動作し得る他バージョンを正式対応と呼ばない。[S05/S11](12-evidence-and-sources.md)
- runtime/peer/optional/bundled dependenciesはなし。開発ツール、比較ライブラリはdevDependenciesへ置く。
- `sideEffects: false` は外部観測可能なimport時処理を追加しないことを前提にする。import時のprivateな作業領域確保は許可する。
- bundle、minify、native addon、WASM、source mapは使わない。TSの素直なビルド結果を測り、配布する。

## テンプレートとコマンド

`templates/project/` の設定を対象リポジトリへコピーする。package.jsonのscriptが指す未実装スクリプトも必ず作成する。テンプレート自体を完成した製品リポジトリと誤認しない。README-TEMPLATE.mdをREADME.mdへ移し、CHANGELOG.mdも作成する。全体checkは対象ファイルとスクリプトが揃ってから実行する。lintとtypecheckは公開型を読むため、それぞれのscriptの先頭でbuildする。ソース型への迂回で未生成distの問題を隠さない。

| コマンド | 成功条件 |
| --- | --- |
| `npm run format:check` | 指定の整形規則に一致 |
| `npm run lint` | 型情報付きlint、警告0 |
| `npm run typecheck` | srcとtest-typesのstrict検査 |
| `npm run check:approved` | 採用コードとコメント除去後の生成JSが一致 |
| `npm run build` | approved検査後、distだけをcleanしてtscで生成 |
| `npm test` | ビルド済み成果物に対するT-01〜T-18 |
| `npm run coverage` | srcに対応するdistの行・分岐・関数100%（補助指標） |
| `npm run verify:pack` | 実tarballの内容・consumer実行・型解決 |
| `npm run check` | 通常の品質ゲートをまとめて実行 |
| `npm run bench` | 06の全比較と報告生成 |

テストrunnerは `scripts/run-tests.mjs` でファイルを列挙し、spawnの引数配列でNodeへ渡す。OSごとに異なるshell globへ依存しない。`--coverage`指定時はNode標準のcoverageと閾値を設定し、集計対象を生成ライブラリのdistファイルに限定する。fixtureやベンチのカバレッジを混ぜない。全分岐100%だけでT-01〜T-18を省略してはいけない。

## 再現可能性

採用する開発依存はバージョンを完全固定し、生成したpackage-lock.jsonをcommitする。CIは `npm ci --ignore-scripts` で導入する。導入後にビルド・検査を明示的に呼ぶ。初回導入で信頼できる依存に必要な処理がある場合は内容を調べ、根拠を文書化して明示実行する。環境に合わせて無差別にinstall scriptsを有効化しない。

同一checkout/lockfile/compiler設定でclean buildを2回行い、distの内容hashを比較する。生成時刻・絶対パス・乱数をdistへ埋め込まない。tar.gzには梱包メタデータが入るため、ここではdistの同一性を必須とする。

## npm tarballの検証

1. buildを成功させ、`npm pack --dry-run --json --ignore-scripts` で一覧を取得する。
2. `npm pack --json --ignore-scripts` で実ファイルを作成する。これは公開ではない。[S09](12-evidence-and-sources.md)
3. package.json、README、CHANGELOG、distの.js/.d.ts、公開時に確定したLICENSE以外が入っていないことを検査する。
4. src、test、bench、specification、artifacts、秘密情報、node_modules、.env、テスト用モックを含めない。
5. 別の一時consumerにtarballを `--ignore-scripts --omit=dev` で導入する。
6. パッケージ名のroot importで `fastUUID()` を実行し、正準形式を確認する。
7. TS consumerで型がstringに解決し、引数付き呼出しやdefault importが拒否されることを確認する。
8. 通常のパッケージ解決で `package-name/generator` や `package-name/internal` をimportできないことを確認する。

検査は実際のpack結果のJSONからファイル一覧を取得する。手書きの想定一覧だけをテストして合格にしない。

## CIの必須構成

| Job | 環境 | 内容 |
| --- | --- | --- |
| quality | Linux x64 / Node 24の対応patch | format、lint、typecheck、approved、build、test、coverage、pack |
| compatibility-min | Linux x64 / 22.24.0、24.24.0、26.15.0 | 最低対応版のtest、pack consumer |
| compatibility-current | Linux x64 / 22、24、26の各最新patch | test、pack consumer |
| platform | Windows x64とmacOS arm64 / Node 24対応patch | test、pack consumer、型解決 |
| performance | 固定したLinux x64 / Node 24参照環境 | 06の性能評価。重い比較は専用または手動Job |

実行できなかった環境を対応検証済みと報告しない。最低版と最新patchが同じ場合は重複jobをまとめてよい。正式な対応Nodeの追加・削除はengines/CI/README/ポリシーを同時変更する。

CIは読取り中心の最小権限、不要な秘密情報なし、依存install scripts無効で実行する。GitHub Actions等の外部actionは公式配布元の検証したcommit SHAで固定し、取得時点の根拠を記録する。存在未確認のSHAを作らない。外部公開workflowはこの実装依頼では追加・実行しない。

## 公開時に残る事項

名前、ライセンス、著作権者、公開先、version、アクセス権は所有者が決める。private仮名のままでも上記のローカル検証はできる。`private: false`への変更やpublishはこの作業の自動延長にしない。npm設定の意味は公式資料を参照する。[S10](12-evidence-and-sources.md)
