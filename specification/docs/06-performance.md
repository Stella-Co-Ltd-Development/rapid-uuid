# 06 性能評価仕様

## 目的と対象

性能評価は採用済み実装をライブラリ化した結果の確認である。アルゴリズム選定をやり直す工程ではない。[approved/fast-uuid.ts](../approved/fast-uuid.ts) を基にした **ビルド済みの配布予定コード** を測定する。ソースTSだけを測り、配布JSを未確認にしない。

過去のベンチは [reference/benchmark/results.json](../reference/benchmark/results.json) にある。これは参考実測であり、今回作成するパッケージの合格証拠ではない。現在の実装と環境で新しく実行する。

## 主比較

| 比較名 | 対象 | 条件 |
| --- | --- | --- |
| candidate | 作成するライブラリの `fastUUID` | 配布予定のdistまたはtarballからimport |
| native | `node:crypto.randomUUID` | 標準設定、entropy cache有効 |
| previous-byte-lut | 前案の文字列連結LUT | 4,096 UUID分、CSPRNG |
| uuid | `uuid@14.0.3` の `v4()` | 既定、引数なし |
| lukeed-secure | `@lukeed/uuid@2.0.1/secure` | secureのnamed `v4` |
| uuid-random | `uuid-random@1.3.2` | 既定 |

比較依存はベンチ用の開発依存とし、製品のruntime dependencyにしない。バージョンを更新する場合はlockfileと報告書に明記し、過去の同名結果と無条件に比較しない。

任意の補足比較として、`uuid-random`のBUFFER_SIZE=65,536と、`uuid.v4(options)`の空options経路を別行で示してよい。主比較の既定設定をすり替えない。Math.random版、短いID、binary返却、UUID v7を同条件のランキングに混ぜない。

## 必須workload

```js
// char: 生成＋先頭文字参照
checksum += generate().charCodeAt(0);

// json: 生成＋1オブジェクトのJSON化
checksum += JSON.stringify({ id: generate() }).charCodeAt(7);

// utf8: 生成＋事前確保した36バイトBufferへのUTF-8書込み
output.write(generate(), 0, 36, 'utf8');
checksum += output[i % 36];
```

これは3種類の独立した処理であり、1列目へ2列目を積み増す計算ではない。`char`を「生成のみ」と呼ばない。文字列連結や平坦化の扱いはV8に依存するため、charCodeAt(0)だから残り35文字が作られていない等の断定をしない。

## 固定した測定手順

1. 型・機能テスト・採用実装との同値検査を先に通す。
2. 1方式×1workloadを1つの新規Node子プロセスで測る。性能を測る子プロセスは同時実行しない。
3. import・LUT作成等は計測外にし、20万回ウォームアップする。
4. 50万回の操作を1サンプルとし、5サンプル測る。計時はループ全体の外側で `performance.now()` 等を使う。
5. 同一条件を独立プロセス3回で実行する。固定seedでジョブ順をシャッフルし、seedと順序を保存する。
6. 各サンプルは `elapsed_ms * 1e6 / iterations` でns/opへ換算する。
7. 各プロセスの5サンプルの中央値を取り、その3つの中央値を表へ使う。各生値も必ず保存する。
8. チェックサムを出力して実際の返却値を消費する。長さだけを見たり、結果をすべて破棄したりしない。

計測区間に含めるもの：乱数補充、返却文字列の作成、workloadの処理、自然なGC。
計測区間に含めないもの：import、初期テーブル作成、ビルド、ウォームアップ、結果ファイルの書込み。
計測中の強制GCは禁止。全方式に同じ条件なら、ウォームアップ前の強制GCは許す。coverage、inspector、トレース、プロファイラを付けた結果を通常計測と混ぜない。

## 受入基準

以下は**この仕様で定めた工学上の受入目標**であり、ユーザーが数値指定したSLAでも、すべてのマシンへの保証でもない。参照性能環境はLinux x64 / Node.js 24系の同一パッチ・同一マシンとする。使ったCPU・OS・Node・V8・OpenSSLを記録する。AMD EPYCや54.7nsを再現すること自体は必須にしない。

`speedup = baseline_ns / candidate_ns`、`time_ratio = candidate_ns / baseline_ns` と定義する。

| 判定 | 条件 |
| --- | --- |
| charの高速化 | native、previous-byte-lutの両方に対してspeedup ≥ 1.20 |
| jsonの悪化防止 | native、previous-byte-lutの両方に対してtime_ratio ≤ 1.05 |
| utf8の悪化防止 | native、previous-byte-lutの両方に対してtime_ratio ≤ 1.05 |
| 既存リリースからの回帰 | 同一条件で各workloadのtime_ratio ≤ 1.05（最初のライブラリ化時は該当なし） |

比較ライブラリすべてに勝つことは合格の必要条件ではない。通常CIの共有runnerで固定ns/opを必須ゲートにしない。参照環境のG-10はライブラリ化の受入に必要だが、全Node/全CPUへ同じ倍率を保証しない。

### ノイズ・未達の扱い

- 中央値だけで判断が不明瞭なら、同条件の完全なバッチを追加し、全試行を保存する。都合のよい試行だけを採用しない。
- 各方式/workloadでプロセス中央値の最大/最小が1.25を超える、または独立した完全バッチ間で合否が反転した場合、PASSにはせず `BLOCKED`（測定不安定）として原因を調べる。この1.25は安定性の運用基準で、信頼区間ではない。
- 条件を安定化できた場合は、それ以前の結果を破棄せず、採用したバッチと理由を記録する。
- 安定した計測で基準未達なら `FAIL`。型、乱数品質、API、採用方式を弱めて合格へ変更しない。採用実装のまま梱包・ビルドによる追加コスト等を調べ、残る未達を報告する。
- 参照環境がなければ `NOT_RUN` または `BLOCKED`。別環境の結果を参考として付けてよいが、参照環境のPASSに置換しない。

## 補助測定

コールドimport、初回呼出し、枯渇時補充、長時間のメモリ傾向を別の実験として記録することを推奨する。定常スループットと混同しない。4,096回に1回の補充は約0.0244%であり、p99/p99.9だけでは補充を捉えない場合がある。補充の最大時間を保証値にしない。

## 保存すべき証拠

`artifacts/bench/<run-id>/` に次を残す。

- 生サンプル、プロセス中央値、集計値、チェックサム、ジョブ順。
- CPU、OS、arch、Node、V8、OpenSSL、依存バージョン、起動フラグ。
- 実装ソースまたはcommit、distファイルのSHA-256、lockfileのSHA-256。
- ウォームアップ・反復数・サンプル数・プロセス数・集計方法。
- 実行コマンド、開始/終了時刻、異常終了、既知の負荷、除外理由。
- `PASS/FAIL/NOT_RUN/BLOCKED` と数式で算出した比較比率。

最低限の項目は [benchmark-report.schema.json](../spec/benchmark-report.schema.json) に定義する。スキーマに適合していることだけでは数値の正しさや測定実施を証明しない。
