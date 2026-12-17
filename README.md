# @replace-me/fast-uuid

Node.js向けのUUID v4生成ライブラリです。4,096 UUID分の暗号乱数プール、256要素の数値LUT、36バイトのASCII作業BufferとDataViewによる直接書込みを使用し、同期的にUUID v4文字列を返します。

`@replace-me/fast-uuid` は公開名が決まるまでの仮名です。現在は `private: true`、バージョン `0.0.0`、ライセンス `UNLICENSED` の仮設定です。

## 対応環境

- Node.js: `^22.24.0 || ^24.24.0 || ^26.15.0`（22.24.0以上、24.24.0以上、26.15.0以上）
- モジュール形式: ESMのみ。ビルド済みJavaScriptと型宣言（`.d.ts`）を配布します
- TypeScript利用時: 5.9.3以上
- 実行時依存: 0件（`node:crypto` と `node:buffer` のみ使用）
- 対象外: ブラウザ、Bun、Deno、CommonJS専用ビルド

## 使用方法

```ts
import { fastUUID } from '@replace-me/fast-uuid';

const id: string = fastUUID();
```

公開APIはルートからのnamed export `fastUUID(): string` のみです。同期関数で、引数やオプションはありません。default export、`v4` などの別名、subpath exportは提供しません。

成功時は小文字ASCIIの36文字、`8-4-4-4-12` 形式で、versionは`4`、variantは`8`・`9`・`a`・`b` のいずれかです。version/variant以外の入力122ビットを保持します。乱数入力が全ゼロの場合も `00000000-0000-4000-8000-000000000000` を返します。

## 乱数源・補充・例外

乱数源は `node:crypto.randomFillSync` のみです。import時には乱数を取得せず、初回呼び出し時とプール枯渇時に65,536バイト（4,096 UUID分）を同期的に補充します。バックグラウンド補充や非同期APIはありません。補充を含む呼び出しは、通常のキャッシュ内払い出しより長くかかることがあります。

`randomFillSync` が例外を投げた場合、同じ例外オブジェクトを同期的に呼び出し元へ伝播し、UUIDは返しません。補充に失敗した部分的更新領域は使用せず、次回の呼び出しでプール全体を再補充します。`Math.random`、時刻、カウンター、独自PRNGへのフォールバックはありません。

## 安全性と制約

- 各呼び出しは、同じ補充世代の未使用16バイト区間を消費します。生成済みUUIDを再利用するものではありません。
- UUID v4は確率的な識別子です。異なる呼び出しの文字列が絶対に一致しないこと、および暗号鍵・認証トークンとして適合することは保証しません。
- 乱数プールとカーソルを含む実行中メモリを複製し、その複製から実行を再開するsnapshot・checkpoint・VM clone復元には対応しません。複製されたプールが同じ未使用区間を払い出す可能性があります。
- 通常の `worker_threads` のworkerは独立したモジュール状態を持ちます。内部Bufferをworkerや共有メモリへ転送するAPIはありません。
- プロセスメモリを読める相手からの秘匿、使用済み乱数のゼロ化、FIPS認証は提供しません。

## 性能

ビルド済み `dist/index.js` の `fastUUID` と、同じ環境で実行した比較対象の実測値です（ns/op、小さいほど高速）。この表は macOS arm64 / Node.js 24.24.0 上での追補実測であり、仕様が定める参照性能環境（Linux x64 / Node.js 24の対応patch）では実行していません。そのため性能受入（G-10）の状態は `NOT_RUN` であり、この数値を参照環境の合格証拠として扱いません。

| 比較名                                      | 生成＋先頭文字参照 (`char`) | 生成＋JSON化 (`json`) | 生成＋UTF-8書込み (`utf8`) |
| ------------------------------------------- | --------------------------: | --------------------: | -------------------------: |
| `candidate` (`dist/index.js` の `fastUUID`) |                        51.9 |                 128.3 |                       76.5 |
| `native` (`node:crypto.randomUUID`)         |                       147.1 |                 220.7 |                      193.1 |
| `previous-byte-lut`（前案の文字列連結LUT）  |                       135.5 |                 206.4 |                      182.3 |
| `uuid@14.0.3` の `v4()`                     |                       169.1 |                 239.3 |                      214.5 |
| `@lukeed/uuid@2.0.1/secure` の `v4`         |                       161.5 |                 233.9 |                      215.3 |
| `uuid-random@1.3.2` の既定設定              |                       180.4 |                 252.2 |                      227.3 |

この追補実測での比率は次のとおりです。

- `char`: `speedup = baseline_ns / candidate_ns` は `native` に対して 2.84、`previous-byte-lut` に対して 2.61
- `json`: `time_ratio = candidate_ns / baseline_ns` は `native` に対して 0.58、`previous-byte-lut` に対して 0.62
- `utf8`: `time_ratio = candidate_ns / baseline_ns` は `native` に対して 0.40、`previous-byte-lut` に対して 0.42

測定環境は macOS 25.5.0 arm64（Apple M5 Max、18 CPU）、Node.js v24.24.0、V8 13.6.233.17-node.66、OpenSSL 3.5.10 です。各方式・各workloadにつき独立した新規Node子プロセスを3回起動し、同時実行はしていません。各子プロセスで20万回ウォームアップした後、50万回の操作を5サンプル測定しました。計時はループ全体の外側で `performance.now()` を使い、`elapsed_ms * 1e6 / iterations` でns/opへ換算しています。各プロセスの5サンプルの中央値を求め、その3プロセスの中央値を表に使いました。ジョブ順は固定seed（`0x6d2b79f5`）でシャッフルしています。

3種類のworkloadは独立した処理で、それぞれ生成に次の処理を加えたものです。

```js
// char: 生成＋先頭文字参照
checksum += generate().charCodeAt(0);

// json: 生成＋1オブジェクトのJSON化
checksum += JSON.stringify({ id: generate() }).charCodeAt(7);

// utf8: 生成＋事前確保した36バイトBufferへのUTF-8書込み
output.write(generate(), 0, 36, 'utf8');
checksum += output[i % 36];
```

import、LUT作成、ウォームアップ、ビルド、結果書込みは計測外です。測定中の乱数補充、返却文字列の作成、workloadの処理、自然なGCは計測に含みます。計測中の強制GCは使用していません。この追補実測では全グループのプロセス中央値の最大/最小が1.076（運用上の安定性基準1.25未満）でしたが、完全バッチは1回のみで、バッチ間の合否反転は確認していません。

生データと環境・hash・ジョブ順は `artifacts/bench/20261217T070009Z-darwin-arm64/report.json`、同ディレクトリの `raw.json` と `jobs.json` に保存しています。仕様パック同梱の過去参考値（`reference/benchmark/`）は別環境での記録であり、今回の実測値ではありません。

再実行は次のとおりです。

```sh
npm ci --ignore-scripts
npm run bench
```

`npm run bench` は先にビルドし、全比較を実行して `artifacts/bench/<run-id>/report.json`、`raw.json`、`jobs.json` を保存します。Linux x64 / Node.js 24の対応patchで実行すると参照環境の受入判定を行います。それ以外の環境では実測値を保存しつつ、参照環境の受入状態を `NOT_RUN`（測定が不安定な場合は `BLOCKED`）として記録します。

## 開発

```sh
npm ci --ignore-scripts
npm run check:approved
npm run build
npm test
npm run coverage
npm run verify:pack
npm run check
npm run bench
```

テストと性能測定はビルド済みの `dist/` と実際のnpm tarballを対象にします。比較ライブラリはベンチマーク用の開発依存であり、実行時依存には含まれません。

## ライセンス

正式なライセンス、著作権者、パッケージ名、公開先は未確定です。現在の `UNLICENSED` とパッケージ名は仮値であり、このリポジトリの作業では `npm publish` を実行していません。
