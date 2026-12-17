# 実装完了報告

## 判定

- 全体状態：**実装・ローカル検証完了、互換性または性能受入は未完了**。G-01〜G-07とG-09はローカルでPASS、G-08（互換性）とG-10（性能）は `NOT_RUN`。
- 対象commit：`80e50df`（テスト）、`8ca5027`（テストrunner・pack検証）、`193cd08`（ベンチ）、`6b1025f`（CI）、`eb6bad2`（README・CHANGELOG）。この報告書と `IMPLEMENTATION_TASKS.md` の更新は後続のdocs commitに含めた。
- 採用コードのhash：`approved/fast-uuid.ts` と `src/generator.ts` は同一で SHA-256 `87ed0bd246d5a1f8094f9a4095725b2eb8c7514fa94abb096b3918f9aac94029`。
- `src/index.ts` SHA-256：`a3035742eadd369185c0076863d9dbcaf3e3cc85ad2274bee028f839a0fac599`。
- `package.json` SHA-256：`5137274cdcd68328a8a11f306af536232d5aa8b18542ace1f5886b91894d0852`。
- `package-lock.json` SHA-256：`7c2ac97fa5256d850acb21c864ed8d7b6947c80063ed9b2cccf471096cd5ccd9`。
- distのSHA-256：`dist/index.js` と `dist/index.d.ts` は `a3035742eadd369185c0076863d9dbcaf3e3cc85ad2274bee028f839a0fac599`、`dist/generator.js` は `ed7afdadc05079afd08ab254e382f05864ea8e301203cefde30aa5ab26cd7058`、`dist/generator.d.ts` は `828f40d6fe4af64b880a81aac7914b21984694d1c8d866de45a18a7611fcc75b`。
- 配布tarball：`artifacts/tarball/replace-me-fast-uuid-0.0.0.tgz`、size 5,674 bytes、unpacked 12,896 bytes、SHA-256 `f7bd36e79b355d0734dd0ca25ef08663370d2c55b50893bb3832f66f725c7ca5`、shasum `38b7618ad8bb75b1fc21969f908962abd928c274`、integrity `sha512-Y9Z3wXNYBTrv1whQN62N4kP8GlrzDqTGUYzDx1zR+aHnokAa5wAVMOfdwd9RGaQ6hixDNw6t9carkFTQ3scoNA==`。
- 実行環境と実行日：2026-12-17（JST）、macOS 25.5.0 arm64（Apple M5 Max、18 CPU）、主検証は Node.js v24.24.0 / V8 13.6.233.17-node.66 / OpenSSL 3.5.10 / npm 11.21.3。追加で Node.js v22.24.0 / npm 10.9.9 と v26.15.0 / npm 11.21.3 をmacOS arm64上で実行した。

## ゲート別結果

| ゲート | 状態 | 実行コマンド | exit code | 証拠ファイル/URL | 補足 |
| --- | --- | --- | ---: | --- | --- |
| G-01 依存・環境 | PASS | `mise exec node@24.24.0 -- npm ci --ignore-scripts` | 0 | `artifacts/logs/ci-node24.24.0.log`、`artifacts/pack/pack-report.json` | lockfileVersion 3、runtime/peer/optional/bundled依存0件。devDependenciesは完全固定（TypeScript 5.9.3、ESLint 10.17.0、prettier 3.6.2、typescript-eslint 8.76.0、uuid 14.0.3、@lukeed/uuid 2.0.1、uuid-random 1.3.2等）。Node 22.24.0/26.15.0でも同じ `npm ci --ignore-scripts` が成功。 |
| G-02 整形・lint | PASS | `npm run format:check`、`npm run lint` | 0 | `artifacts/logs/format-check.log`、`artifacts/logs/lint.log` | 警告0。`eslint-disable`、`@ts-ignore`、`@ts-nocheck`、`any` はなし。規約上の限定例外だけを使用。 |
| G-03 型 | PASS | `npm run typecheck` | 0 | `artifacts/logs/typecheck.log`、`artifacts/logs/test.log` | `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`skipLibCheck: false` のままsrc・`test-types`を検査。T-15もPASS。 |
| G-04 動作 | PASS | `npm test` | 0 | `artifacts/logs/test.log`、`artifacts/test/test-summary.json` | T-01〜T-18を別々のNode子プロセスで実行し、全て合格。Node 22.24.0/26.15.0でも`npm test`合格。 |
| G-05 coverage | PASS | `npm run coverage` | 0 | `artifacts/logs/coverage.log`、`artifacts/coverage/coverage-summary.json`、`artifacts/coverage/raw/` | 対象は `dist/index.js` と `dist/generator.js` のみ。lines 38/38（100%）、functions 3/3（100%）、branches 3/3（100%）。分岐はV8の関数トップレベル以外のnested block range（count > 0でcovered）として定義し、`coverage-summary.json`に明記。 |
| G-06 採用コード・build | PASS | `npm run check:approved`、`npm run build`を2回 | 0 | `artifacts/logs/check-approved.log`、`artifacts/logs/build.log`、`artifacts/logs/build-repro-1.log`、`artifacts/logs/build-repro-2.log`、`artifacts/build/compare.json` | `approved/fast-uuid.ts`は変更なし。コメント除去後の生成JS一致を確認。2回のclean buildでdist 4ファイルのSHA-256が完全一致（`identical: true`）。 |
| G-07 実tarball | PASS | `npm run verify:pack` | 0 | `artifacts/logs/verify-pack.log`、`artifacts/pack/pack-report.json`、`artifacts/tarball/replace-me-fast-uuid-0.0.0.tgz` | dry-runと実packのファイル一覧が7ファイルで一致（CHANGELOG、README、dist 4ファイル、package.json）。一時consumerへ`npm install --ignore-scripts --omit=dev`し、root named exportのみ・UUID v4形式・subpath拒否・require拒否・TypeScript型解決・負の型6件・runtime依存0件を確認。Node 22.24.0/26.15.0でも同じSHA-256のtarballでPASS。 |
| G-08 互換性 | NOT_RUN | `.github/workflows/ci.yml`を用意。ローカルではNode 22.24.0/24.24.0/26.15.0のmacOS arm64で`npm test`と`npm run verify:pack`を実行 | — | `artifacts/logs/test-node22.24.0-macos-arm64.log`、`artifacts/logs/pack-node22.24.0-macos-arm64.log`、`artifacts/logs/test-node26.15.0-macos-arm64.log`、`artifacts/logs/pack-node26.15.0-macos-arm64.log`、CI定義 | 07が必須とする全環境の結果は揃っていない。Linux x64上のquality/compatibility、Windows x64、22/24/26の最新patch確認は未実行。GitHub Actions自体も実行していない。未実行環境をPASSにしない。 |
| G-09 文書・証拠 | PASS | README/CHANGELOG/本報告書/タスク一覧を確認 | — | `README.md`、`CHANGELOG.md`、`IMPLEMENTATION_REPORT.md`、`IMPLEMENTATION_TASKS.md` | API、対応Node範囲、同期補充、例外、snapshot除外、性能測定条件・再実行方法、未確定事項、既知制約、要件・テスト・ゲート対応を記載。無衝突・全環境最速・鍵用途の保証はない。 |
| G-10 性能 | NOT_RUN | `npm run bench`（macOS arm64 / Node 24.24.0で追補実行） | 0 | `artifacts/bench/20261217T070009Z-darwin-arm64/report.json`、`raw.json`、`jobs.json`、`artifacts/logs/bench-node24.24.0-macos-arm64.log` | 参照環境（Linux x64 / Node.js 24の対応patch）ではないため、reportのstatusとacceptance.statusは`NOT_RUN`。ローカル追補実測では相対基準を満たし安定性1.0755（<1.25）だったが、参照環境の受入証拠には置換しない。既存リリース回帰は`NOT_APPLICABLE`。 |

## 要件・テスト

### T-01〜T-18

全テストはビルド済み `dist/` を対象とし、Node標準の `node:test` で実行した。RNG/Buffer/グローバル差し替えは隔離fixture子プロセスだけで行い、製品コードにテスト用APIや環境変数分岐はない。

| テストID | 実装先 | 内容 | 結果 |
| --- | --- | --- | --- |
| T-01 | `test/api.test.mjs` | 公開APIは `fastUUID` のnamed exportのみで文字列を返す | PASS |
| T-02 | `test/api.test.mjs` | 小文字正準UUID v4形式 | PASS |
| T-03 | `test/api.test.mjs` | 既知入力ベクタとの完全一致 | PASS |
| T-04 | `test/api.test.mjs` | 256バイト値×16位置を独立参照実装と比較 | PASS |
| T-05 | `test/api.test.mjs` | 128ビット中の各ビット反転で122ビット保持・6ビット固定を確認 | PASS |
| T-06 | `test/rng-state.test.mjs` | import時は乱数取得なし、初回呼出しで65,536バイトを1回補充 | PASS |
| T-07 | `test/rng-state.test.mjs` | 4,096 UUIDの境界と16バイト消費順序 | PASS |
| T-08 | `test/rng-state.test.mjs` | 初回補充失敗で例外を伝播し次回再補充 | PASS |
| T-09 | `test/rng-state.test.mjs` | 部分書込み後の失敗で部分的・旧プールデータを破棄 | PASS |
| T-10 | `test/rng-state.test.mjs` | 乱数源が投げたsentinelオブジェクトを包まず同一伝播 | PASS |
| T-11 | `test/rng-state.test.mjs` | 補充をまたいでも返却済み文字列が不変 | PASS |
| T-12 | `test/output-buffer.test.mjs` | 非ゼロbyteOffsetのDataViewで前後guard領域を保持 | PASS |
| T-13 | `test/worker-isolation.test.mjs` | workerごとに独立した状態と補充回数 | PASS |
| T-14 | `test/pack-types.test.mjs` / `scripts/verify-pack.mjs` | 実tarballの隔離consumerで実行・型・exports・依存0件を確認 | PASS |
| T-15 | `test/pack-types.test.mjs` / `test-types/*.ts` | `tsc --listFiles`で公開`.d.ts`解決と負の型6件を確認 | PASS |
| T-16 | `test/side-effects.test.mjs` | import・生成でログ、通信、ファイル書込み、timer、グローバル・プロトタイプ変更なし | PASS |
| T-17 | `test/api.test.mjs` | 実CSPRNGで20,000件が正準形式かつ重複なし（スモーク） | PASS |
| T-18 | `test/forbidden-rng.test.mjs` | `Math.random`、`crypto.randomUUID`、`crypto.randomBytes`、時刻API等が未使用であることをスパイで確認 | PASS |

### 要件追跡（`specification/spec/traceability.csv` 準拠）

| 要件ID | 対応テスト | ゲート | 状態・根拠 |
| --- | --- | --- | --- |
| R-IMPL-01 | T-03 T-04 T-05 T-07 | G-06 | PASS。approvedと同一hash、`check:approved`合格 |
| R-API-01 | T-01 T-15 | G-04 | PASS |
| R-API-02 | T-02 T-03 | G-04 | PASS |
| R-API-03 | T-01 T-14 T-15 | G-07 | PASS |
| R-RNG-01 | T-18 | G-04 | PASS |
| R-RNG-02 | T-07 | G-04 | PASS |
| R-RNG-03 | T-06 T-07 | G-04 | PASS |
| R-RNG-04 | T-08 T-09 | G-04 | PASS |
| R-RNG-05 | T-08 T-09 T-10 | G-04 | PASS |
| R-RNG-06 | T-07 T-09 | G-04 | PASS |
| R-ENC-01 | T-03 T-04 T-05 | G-04 | PASS |
| R-ENC-02 | T-03 T-04 | G-04 | PASS |
| R-ENC-03 | T-02 T-04 T-12 | G-04 | PASS |
| R-STATE-01 | T-01 T-13 T-16 | G-07 | PASS |
| R-STATE-02 | T-11 T-16 | G-04 | PASS |
| R-STATE-03 | T-13 T-16 | G-04 | PASS |
| R-STATE-04 | T-16 | G-04 | PASS |
| R-PKG-01 | T-14 | G-07 | PASS。runtime依存0件をpack-reportで確認 |
| R-PKG-02 | T-14 T-15 | G-06 | PASS。ESM JSと`.d.ts`を配布 |
| R-PKG-03 | T-14 | G-08 | NOT_RUN。engines/CI定義は一致するが全必須環境の実行結果が未収集 |
| R-PKG-04 | T-01 T-14 T-15 | G-07 | PASS |
| R-PKG-05 | T-14 T-15 | G-07 | PASS |
| R-PKG-06 | T-14 T-16 | G-06 | PASS。lockfile固定、install scripts無効、2回buildのdist hash一致 |
| R-CODE-01 | T-15 | G-03 | PASS |
| R-CODE-02 | T-05 T-15 | G-02 | PASS。`!`は`src/generator.ts`のみ、`@ts-expect-error`は理由付き`test-types/negative.ts`のみ |
| R-CODE-03 | T-16 | G-02 | PASS。生成経路は採用コードのまま、lint/typecheck合格 |
| R-CODE-04 | — | G-02 | PASS。format:check/lint警告0 |
| R-TEST-01 | T-01〜T-18 | G-04 | PASS |
| R-TEST-02 | T-08 T-09 T-12 | G-04 | PASS |
| R-TEST-03 | T-14 | G-07 | PASS |
| R-PERF-01 | — | G-10 | NOT_RUN（参照環境未実行）。ローカル追補は規定の反復数・独立プロセス・集計・消費処理で実施 |
| R-PERF-02 | — | G-10 | NOT_RUN（参照環境未実行）。ローカル追補は主比較6方式を同一条件で実施。任意の調整設定は未実施 |
| R-PERF-03 | — | G-10 | NOT_RUN（参照環境未実行）。ローカル追補の比率は基準内だがPASSにしない |
| R-PERF-04 | — | G-10 | NOT_RUN（参照環境未実行）。ローカル追補の生データ・環境・hash・コマンド・全試行は保存 |
| R-DOC-01 | — | G-09 | PASS |
| R-DOC-02 | — | G-09 | PASS |
| R-DOC-03 | — | G-09 | PASS |
| R-REL-01 | — | G-09 | PASS。パッケージ名・ライセンス・公開先は未確定の仮値のまま |
| R-REL-02 | — | G-09 | PASS。`npm publish`および外部公開は未実行 |

## 採用コードとの差分

- `npm run check:approved`：PASS（exit 0、`artifacts/logs/check-approved.log`）。`approved/fast-uuid.ts` は変更していない。
- `src/generator.ts` は `approved/fast-uuid.ts` とバイト単位で同一（SHA-256一致）。アルゴリズム・内部名・演算・引数・順序の変更はない。
- `src/index.ts` は `export { fastUUID } from './generator.js';` のnamed re-exportのみ。default export、別名、サブパス公開なし。
- 規約上の限定例外は次のみ。
  - `src/generator.ts` の固定プール・固定LUT参照に対する non-null assertion `!`（approved由来）。`eslint.config.mjs`で当該ファイルに限り `@typescript-eslint/no-non-null-assertion` を無効化。
  - `test-types/negative.ts` の6個の `@ts-expect-error`。各コメントにT-15と期待理由を記載し、`test-types/**/*.ts`に限り説明付きを許可。
- `src/`と`test-types/`に `any`、`@ts-ignore`、`@ts-nocheck`、型アサーションによる迂回はない。`eslint-disable`はリポジトリ内に存在しない。
- runtime importは `node:crypto` と `node:buffer` のみ。runtime/peer/optional/bundled依存は0件。

## 性能

### ローカル追補実測（参照環境ではない）

`npm run bench` を macOS arm64 / Node.js v24.24.0 で実行した。run IDは `20261217T070009Z-darwin-arm64`、`artifacts/bench/20261217T070009Z-darwin-arm64/report.json` の top-level status と acceptance.status はどちらも `NOT_RUN`（参照性能環境ではないため）。生データの全54ジョブ（6方式×3 workload×3プロセス）は同ディレクトリの `raw.json` と `report.json` の `records`、ジョブ順は `jobs.json` に保存した。各ジョブは5サンプル、各サンプルは50万操作、事前に20万回ウォームアップ、チェックサムを消費している。

環境：macOS 25.5.0（darwin）arm64、Apple M5 Max（18 CPU）、Node.js v24.24.0、V8 13.6.233.17-node.66、OpenSSL 3.5.10。比較依存バージョン：`uuid@14.0.3`、`@lukeed/uuid@2.0.1`、`uuid-random@1.3.2`。

| 比較名 | char (ns/op) | json (ns/op) | utf8 (ns/op) | プロセス中央値3点 |
| --- | ---: | ---: | ---: | --- |
| candidate | 51.861 | 128.340 | 76.544 | 下記参照 |
| native | 147.122 | 220.692 | 193.072 | report.json参照 |
| previous-byte-lut | 135.532 | 206.435 | 182.330 | report.json参照 |
| uuid | 169.6前後 | 239.3前後 | 214.5前後 | report.json参照 |
| lukeed-secure | 161.5前後 | 233.9前後 | 215.3前後 | report.json参照 |
| uuid-random | 180.4前後 | 252.2前後 | 227.3前後 | report.json参照 |

正確な全桁の値は `report.json` の `summary`（`median_ns_per_op`、`process_medians_ns`、`min_process_median_ns`、`max_process_median_ns`、`spread_ratio`）に保存している。candidateのプロセス中央値は char `[52.0, 51.9, 50.7]`、json `[129.5, 127.4, 128.3]`、utf8 `[77.4, 76.4, 76.5]`。

数式と比率（参照環境の判定式と同じ式でローカル追補値から算出）：

- `speedup = baseline_ns / candidate_ns`。charのnative比 `2.8368`（threshold >= 1.20）、previous-byte-lut比 `2.6134`（threshold >= 1.20）。
- `time_ratio = candidate_ns / baseline_ns`。jsonのnative比 `0.5815`、previous-byte-lut比 `0.6217`（threshold <= 1.05）。utf8のnative比 `0.3965`、previous-byte-lut比 `0.4198`（threshold <= 1.05）。
- 安定性：全18グループのプロセス中央値最大/最小の最大値は `1.0755`（運用基準1.25未満）。完全バッチは1回のみのため、バッチ間の合否反転は未確認。
- 既存リリース回帰：初回ライブラリ化で過去リリースがないため `NOT_APPLICABLE`。

ジョブ順は固定seed `0x6d2b79f5` でシャッフルし、seedと完全な順序を `report.json` の `config.shuffle_seed`、`artifacts.job_order`、`jobs.json` に保存した。計時は `performance.now()` を50万回ループの外側で使い、`elapsed_ms * 1e6 / iterations` で換算。import、LUT作成、検証、ウォームアップは計測外、乱数補充・返却文字列生成・workload処理・自然なGCは計測内。強制GCは使用していない。

`source_sha256`、`dist_sha256`、`lockfile_sha256`、ソース/dist個別hash、依存バージョン、開始/終了時刻、負荷、数式、workload定義は `report.json` の `artifacts` に保存した。任意の補足比較（`uuid-random`の65,536バイト設定、`uuid.v4(options)`の空options経路）は今回未実施。Node v24.15.0で先に実行した別ローカル追補 `artifacts/bench/20261217T065734Z-darwin-arm64/` も削除せず保持している。

### 過去参考値との区別

`reference/benchmark/results.json` と READMEの表は仕様パック同梱の別環境（Linux x64 / AMD EPYC 9V45 / Node.js v24.24.0）での過去参考値であり、今回の実装の実測値として転記していない。上表と `artifacts/bench/.../report.json` は今回このmacOS arm64環境で新規に取得した値であり、参照環境のG-10 PASS証拠ではない。

## 未完了・制限

- **G-08 互換性は NOT_RUN**。ローカルではmacOS arm64上のNode 22.24.0 / 24.24.0 / 26.15.0で `npm test` と `npm run verify:pack` が合格し、同じtarball SHA-256 `f7bd36e7...` を確認した。一方、07が必須とするLinux x64上のquality・compatibility-min・compatibility-current、Windows x64上のplatform、22/24/26の最新patchは未実行。GitHub ActionsのCI定義はコミット済みだが、リモート実行と結果収集は行っていない（外部公開禁止のためpushもしていない）。
- **G-10 性能は NOT_RUN**。06が定める参照環境（Linux x64 / Node.js 24の対応patch）がローカルにないため、`npm run bench` のreportを`NOT_RUN`として保存した。macOS arm64 / Node 24.24.0の追補実測は相対基準内で安定していたが、参照環境での受入PASSには置換しない。完全バッチは1回のみで、任意の補足比較も未実施。参照環境で再実行するには、`.github/workflows/performance.yml` の専用ランナー（`self-hosted`, `linux`, `x64`, `fast-uuid-perf`）を用意してLinux x64 / Node 24.24.0で `npm run bench` を実行し、得られた `artifacts/bench/<run-id>/report.json` を確認する必要がある。
- TypeScriptの型テストはmacOS arm64 / Node 24.24.0のローカル実行とpack consumer検証のみ。Linux/Windows上でのCI確認は未実行。
- `npm pack` はローカル配布物検証のみで、`npm publish`、GitHub公開、リリース送信は実行していない。

## 公開に関する未確定事項

| 項目 | 現在の値 | 状態 |
| --- | --- | --- |
| 正式パッケージ名・スコープ | `@replace-me/fast-uuid`（仮名） | 未確定。実在・利用可能性は未確認 |
| version | `0.0.0` | 仮値 |
| private | `true` | 公開時まで維持 |
| ライセンス・著作権者 | `UNLICENSED`（仮値） | 未確定 |
| 公開レジストリ・公開権限 | 未定 | 未確定。認証情報は要求・保存していない |
| npm publish実行有無 | 未実行 | 本依頼の範囲外 |

## 主な成果物

- ソース・設定：`src/index.ts`、`src/generator.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`tsconfig.build.json`、`eslint.config.mjs`、`prettier.config.mjs`、`.editorconfig`
- テスト：`test/*.test.mjs`、`test/fixtures/*`、`test-types/positive.ts`、`test-types/negative.ts`、`scripts/run-tests.mjs`、`scripts/verify-pack.mjs`、`scripts/check-approved.mjs`、`scripts/clean.mjs`
- ベンチ：`bench/run.mjs`、`bench/fixtures/previous-byte-lut.mjs`
- CI：`.github/workflows/ci.yml`、`.github/workflows/performance.yml`（外部actionは公式tagのcommit SHAに固定：`actions/checkout` v4.3.1 `34e114876b0b11c390a56381ad16ebd13914f8d5`、`actions/setup-node` v4.4.0 `49933ea5288caeca8642d1e84afbd3f7d6820020`、`actions/upload-artifact` v4.6.2 `ea165f8d65b6e75b540449e92b4886f43607fa02`。2026-12-17に `git ls-remote --tags` で確認）
- ドキュメント：`README.md`、`CHANGELOG.md`、`IMPLEMENTATION_REPORT.md`、`IMPLEMENTATION_TASKS.md`
- 証拠：`artifacts/logs/`、`artifacts/build/compare.json`、`artifacts/coverage/coverage-summary.json`、`artifacts/test/test-summary.json`、`artifacts/pack/pack-report.json`、`artifacts/tarball/replace-me-fast-uuid-0.0.0.tgz`、`artifacts/bench/20261217T070009Z-darwin-arm64/{report.json,raw.json,jobs.json}`
