# 12 根拠資料・既存実測の記録

## 採用コードの由来

[approved/fast-uuid.ts](../approved/fast-uuid.ts) は、この会話でベンチマークしたコードそのものです。[IMPLEMENTATION.json](../approved/IMPLEMENTATION.json) にSHA-256を記録しました。同じコードを過去の比較用プロジェクトにも保持しています。SHA-256が一致することを仕様パック作成時に確認します。

ユーザーはこの測定済み方式を開始時点から使うよう明示しています。アルゴリズム選択の参考案ではなく、ライブラリ化の実装基準として使用します。一方、測定値は特定環境の記録であり、新しいパッケージを検証した証拠ではありません。

## 過去の実測

Node.js v24.24.0 / V8 13.6.233.17-node.66 / OpenSSL 3.5.10 / Linux x64 / AMD EPYC 9V45。
各方式・workloadにつき3独立プロセス、各20万回warmup、50万回×5サンプル。各プロセス中央値の中央値。単位ns/op、小さいほど高速。

| 対象 | 生成＋文字参照 | 生成＋JSON化 | 生成＋UTF-8書込み |
| --- | ---: | ---: | ---: |
| 採用コード：数値LUT＋ASCII Buffer | 54.7 | 145.4 | 75.3 |
| 比較用旧案：文字列LUT | 128.5 | 221.1 | 182.9 |
| Node randomUUID | 135.7 | 260.7 | 203.4 |
| uuid 14.0.3 v4() | 154.3 | 257.4 | 226.7 |
| @lukeed/uuid 2.0.1 secure | 169.9 | 254.0 | 205.3 |
| uuid-random 1.3.2 既定 | 189.6 | 317.6 | 257.4 |
| uuid-random 64 KiB調整 | 167.3 | 285.8 | 251.4 |
| uuid 空options経路 | 762.1 | 960.3 | 872.7 |

生データは [results.json](../reference/benchmark/results.json)、CSVは [results.csv](../reference/benchmark/results.csv)。採用コードは旧案に対して約2.35倍/1.52倍/2.43倍の処理数でした。上の数値は既存測定の転記であり、この仕様書作成のために性能を再測定したものではありません。

参考プロジェクトのREADME、package.json、lockfile、bench、verify、2種類の実装、tsconfigを [reference/benchmark/](../reference/benchmark/README.md) に収録しています。`npm ci --ignore-scripts`後に再実行できますが、元のresults.jsonを上書きするため、再実行用のコピーを作ってください。

参考プロジェクトはTS直接実行や緩い設定を含む測定用のものです。そのpackage.jsonやtsconfigを製品の設定として使ってはいけません。製品設定はtemplates/projectと規範文書に従います。ここにある古い検証スクリプトだけでT-01〜T-18を満たしたと扱わないでください。

## 一次資料

確認日：2026-12-17（日本時間）。リンク先のmainやオンラインドキュメントは将来変わるため、依存パッケージの実行対象はlockfileで固定します。下表は技術的性質の出典です。公開APIを1つに絞ること、対応版、品質ゲート、性能閾値はこの仕様パックによる設計判断です。

| ID | 一次資料 | 用途 |
| --- | --- | --- |
| S01 | [RFC 9562](https://www.rfc-editor.org/rfc/rfc9562.html) | §5.4 UUID v4のビット配置。§6.8–6.9 一意性と乱数。 |
| S02 | [Node.js Crypto](https://nodejs.org/api/crypto.html) | randomFillSyncとrandomUUID。乱数キャッシュと暗号乱数API。 |
| S03 | [Node.js Buffer](https://nodejs.org/api/buffer.html) | byteOffset/byteLength、ASCIIとlatin1、toString。 |
| S04 | [ECMAScript DataView.setUint16](https://tc39.es/ecma262/multipage/structured-data.html#sec-dataview.prototype.setuint16) | littleEndian省略時の扱い。 |
| S05 | [Node.js Packages](https://nodejs.org/api/packages.html) | type、exports、ESM解決、非公開subpath。 |
| S06 | [TypeScript TSConfig](https://www.typescriptlang.org/tsconfig/) | strict、noUncheckedIndexedAccess、exactOptionalPropertyTypes等の設定。 |
| S07 | [Node.js Test runner](https://nodejs.org/api/test.html) | node:test、coverage、プロセスとテストの扱い。 |
| S08 | [Node.js syncBuiltinESMExports](https://nodejs.org/api/module.html#modulesyncbuiltinesmexports) | 組込みモジュールのnamed exportをテストで同期する方法。 |
| S09 | [npm pack](https://docs.npmjs.com/cli/v11/commands/npm-pack/) | ローカルtarballの作成とJSON出力。 |
| S10 | [npm package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/) | private、files、engines、license、dependencies。 |
| S11 | [Node.js Releases](https://nodejs.org/en/about/previous-releases) | 対応Node系列の選定時に参照。状態は将来変わる。 |
| S12 | [uuid公式ソース](https://github.com/uuidjs/uuid/blob/main/src/v4.ts) | 通常v4のnative委譲。実測版14.0.3の配布コードも確認済み。 |
| S13 | [@lukeed/uuid公式README](https://github.com/lukeed/uuid) | v2通常入口とsecure入口、乱数プールの区別。 |
| S14 | [uuid-random公式ソース](https://github.com/jchook/uuid-random/blob/master/index.js) | 既定バッファサイズ、利用可能cryptoの選択。 |
| S15 | [typescript-eslint typed linting](https://typescript-eslint.io/getting-started/typed-linting/) | 型情報を使うlint設定。 |
| S16 | [Node.js Worker threads](https://nodejs.org/api/worker_threads.html) | 独立workerと明示的な共有・転送の区別。 |
| S17 | [Node.js Startup Snapshot](https://nodejs.org/api/v8.html#startup-snapshot-api) | 復元時callbackの対象。任意VM復元と同一視しない。 |

## 証拠の区分

- **実測事実**：reference/benchmarkの生データとその環境。
- **実装基準**：approvedのコードとユーザーの採用指示。
- **仕様として置いた条件**：API、配布形式、対応範囲、相対性能目標、CI。
- **実装後に必要な証拠**：新しいdist/packを対象にしたテスト、CI、ベンチ。

この区分を完成READMEや実装報告でも保持し、過去の記録を将来の保証に置換しない。
