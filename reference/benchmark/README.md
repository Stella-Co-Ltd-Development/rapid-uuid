# UUID v4生成の比較

## 結果

この実行環境では、4,096 UUID分の乱数キャッシュに加えて、36バイトのBufferへASCIIを直接書き込み、最後に `toString('latin1')` する実装が最速でした。

| 方式 | 生成＋先頭文字参照 | 生成＋JSON化 | 生成＋UTF-8書き込み |
| --- | ---: | ---: | ---: |
| 今回のASCII Buffer方式 | 54.7 ns | 145.4 ns | 75.3 ns |
| 前案：4,096 UUID分＋文字列LUT | 128.5 ns | 221.1 ns | 182.9 ns |
| Node.js `crypto.randomUUID()` | 135.7 ns | 260.7 ns | 203.4 ns |
| `uuid@14.0.3` の `v4()` | 154.3 ns | 257.4 ns | 226.7 ns |
| `@lukeed/uuid@2.0.1` の `/secure` | 169.9 ns | 254.0 ns | 205.3 ns |
| `uuid-random@1.3.2` の既定設定 | 189.6 ns | 317.6 ns | 257.4 ns |

小さい値ほど高速です。ns/opは各列の操作全体を表します。

前案に対する処理数の倍率は、それぞれ約2.35倍、1.52倍、2.43倍でした。標準 `randomUUID()` に対しては、約2.48倍、1.79倍、2.70倍でした。この結果はこのCPU・Node.js・処理内容での実測であり、アプリケーション全体が同じ倍率になるという意味ではありません。

## 設定を変更した追加比較

| 設定 | 生成＋先頭文字参照 | 生成＋JSON化 | 生成＋UTF-8書き込み |
| --- | ---: | ---: | ---: |
| `uuid-random` の `BUFFER_SIZE=65536` | 167.3 ns | 285.8 ns | 251.4 ns |
| `uuid.v4(options)` に空オプションを渡す経路 | 762.1 ns | 960.3 ns | 872.7 ns |

`uuid-random` の既定バッファは4,096バイト、つまり256 UUID分です。調整版は64 KiBに変更して `clearBuffer()` してから測定しています。乱数生成関数は既定のままです。

`uuid.v4()` は、このバージョンと環境ではglobal `crypto.randomUUID()` に委譲します。空オプションを渡すと別経路へ進むため、この追加行を通常利用の性能として扱ってはいけません。空オプションのオブジェクトはループ外で一度だけ作成しています。

`@lukeed/uuid` v2の通常エントリーは `Math.random` を使うため、ここでは暗号乱数を使用する `/secure` を測定しました。すべての主比較はUUID v4の36文字列を返すAPIを使っています。

## 測定条件

- Node.js v24.24.0 / V8 13.6.233.17-node.66
- Linux x64 / AMD EPYC 9V45 96-Core Processor
- 各方式・各処理につき独立した子プロセスを3回起動
- 各子プロセスで20万回ウォームアップ後、50万回の操作を5サンプル測定
- 各プロセスの5サンプルの中央値を求め、その3プロセスの中央値を表に使用
- 計測対象の子プロセスは同時実行せず、再現可能な順序でシャッフル
- 初期化・import・型除去・ウォームアップは除外。測定中の乱数補充と自然なGCは含む
- TypeScriptはNode.js 24の型除去機能で実行
- ループ結果のチェックサムを利用し、単に戻り値を捨てる測り方を避けている
- 共有実行環境の影響は残る。小さい差を確定的な順位と解釈しない

各列の実際の処理は次のとおりです。

```js
// 生成＋先頭文字参照
checksum += generate().charCodeAt(0);

// 生成＋JSON化
checksum += JSON.stringify({ id: generate() }).charCodeAt(7);

// 生成＋UTF-8書き込み（出力先Bufferはループ外で確保）
output.write(generate(), 0, 36, 'utf8');
checksum += output[i % 36];
```

先頭文字参照の列は、生成だけを厳密に分離した測定ではありません。JSON化・UTF-8書き込みも別々に含めることで、UUIDを利用する際の処理も比較しています。実際に使用するDBドライバ、ログ、JSONバッチ、Mapキーなどの性能は、アプリ側でも測定してください。

すべての個別測定値、プロセスごとの中央値、最小・最大は `results.json` に保存しています。CSVには各プロセスの中央値の範囲も含めています。この範囲は信頼区間やp99ではありません。

## 採用するコード

`fast-uuid.ts` の `fastUUID()` を使用します。Node.js用で、APIは引数なし・文字列返却です。

```ts
import { fastUUID } from './fast-uuid.js'; // TypeScriptをビルドするプロジェクトの場合

const id = fastUUID();
```

Node.js 24の型除去で直接実行する場合は `.ts` でimportできます。

キャッシュするのは未使用の乱数で、UUIDや乱数ブロックを再利用する方式ではありません。16バイトを消費するたびにカーソルを進め、使い切ると `randomFillSync` で補充します。versionとvariantの6ビットだけを固定し、UUID v4の122ビットのランダムな部分を保持します。

主要な領域は乱数プール64 KiB、数値LUT512バイト、出力Buffer36バイトです。オブジェクト・配列バッファの管理コストやBufferの内部プールの割り当ては別にあります。

出力Bufferはprivateな同期処理で再利用し、呼び出しごとに文字列を返します。返却済み文字列は次の呼び出しで変化しません。通常のworkerごとのimportでは、それぞれが独立した状態を持ちます。

4,096 UUIDごとの補充は同期処理です。定常時スループットの測定結果であり、補充時の最大レイテンシやコールドスタート時間を示すものではありません。

## 再実行

Node.js 24以降で、ZIPを展開したディレクトリ内から実行してください。

```bash
npm ci --ignore-scripts
npm run typecheck
npm run verify
npm run bench
```

`npm run bench` は `results.json` を今回の環境の結果で上書きします。比較用の元の結果を残したい場合は事前にコピーしてください。READMEとCSVの数値は同梱時の測定記録であり、ベンチを再実行しても自動更新されません。

試行回数は `UUID_BENCH_WARMUP`、`UUID_BENCH_ITERATIONS`、`UUID_BENCH_SAMPLES`、`UUID_BENCH_PROCESSES` で調整できます。

## 検証内容

TypeScriptの `strict` と `noUncheckedIndexedAccess` を有効にして型チェックしました。検証スクリプトでは既知の乱数入力に対する文字列化、version/variantの位置、4,096件と8,192件の補充境界、返却済み文字列、補充失敗後の再試行を確認しています。また実際の暗号乱数で20,000件生成し、`uuid` ライブラリで形式とversionを検証しました。

少数の生成結果に重複がないことは、乱数品質や将来の無衝突を証明しません。ランダム性の根拠はNode.jsの暗号乱数と、それを必要なビット位置に保持する変換です。

## 参照

- [Node.js crypto.randomUUID](https://nodejs.org/api/crypto.html#cryptorandomuuidoptions)
- [Node.js Bufferのエンコーディング](https://nodejs.org/api/buffer.html#buffers-and-character-encodings)
- [RFC 9562 §5.4 UUID Version 4](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4)
- [uuid公式ソース](https://github.com/uuidjs/uuid/blob/main/src/v4.ts)
- [@lukeed/uuid公式README](https://github.com/lukeed/uuid)
- [uuid-random公式ソース](https://github.com/jchook/uuid-random/blob/master/index.js)

実行した依存関係は `package-lock.json` に固定しています。公式mainの内容は将来変わり得るため、実行時はインストールした各パッケージのコードも確認しました。
