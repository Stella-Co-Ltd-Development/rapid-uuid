# 05. テスト仕様・合否基準

## 1. 目的と検証対象

本書は高速UUID v4ライブラリの機能・不変条件・例外処理・公開契約を検証するための必須テスト仕様である。MUSTは必須、MUST NOTは禁止を表す。各テストIDについて実装・実行・結果の証拠を残し、未実行を成功扱いしてはならない。

テスト対象はビルド済み`dist/index.js`から公開されるnamed `fastUUID(): string`とする。実装は、ベンチマーク済みの採用コード[approved/fast-uuid.ts](../approved/fast-uuid.ts)を`src/generator.ts`へコピーしたものを起点とする。旧案の文字列LUTから段階開発することや、テスト容易性を理由に別方式へ置換することは禁止する。

採用方式の64 KiBプール、512バイト数値LUT、16箇所のDataView書き込み、lazy補充、例外時の更新順序、`latin1`文字列化を保ったまま検証する。`src/`を直接importして成功しても、配布ライブラリとしての検証完了にはならない。内部状態を取得するexport、RNG注入オプション、公開reset関数をテストのために追加してはならない。

対応するNode.jsは`^22.24.0 || ^24.24.0 || ^26.15.0`であり、3系列をCIで検証する。既存の参考性能値はNode.js 24.24.0でのみ計測済みで、他系列を検証済みとは扱わない。CIの詳細は[07-packaging-ci.md](07-packaging-ci.md)、性能検証は[06-performance.md](06-performance.md)、不変条件は[03-architecture.md](03-architecture.md)を参照する。

## 2. テストの構成

| 対象 | 配置と方法 |
| --- | --- |
| 実行時の契約 | `test/*.test.mjs`。`node:test`と`node:assert/strict`を使用する |
| 状態を差し替えるシナリオ | 新しいプロセス内でmockを準備し、初めて公開entryをimportする |
| worker | `node:worker_threads`を使い、各workerで公開entryを読み込む |
| 型 | `test-types/*.ts`。ビルド済み公開型定義を解決し、TypeScriptで検証する |
| 配布物 | `npm pack`で作ったtarballを独立したconsumerへインストールして検証する |
| 補助fixture | `test/`配下の`.mjs`を許可する。本番のpackage exportsや配布対象へ含めない |

テスト名には`T-01`のようにIDを含める。1つのIDに複数のサブテストを設けてよいが、合否を追跡できる名前を付ける。実際のUUIDを生成するスモークテストを除き、期待結果は決定的にする。

## 3. 状態隔離と乱数モック

### 3.1 新しい状態を確実に作る

モジュールキャッシュに依存するテストは、シナリオごとに新しいプロセスを使う。同一プロセスで状態差し替えテストを並列実行してはならない。テストランナーのファイル隔離を使う場合も、そのファイル内のシナリオ同士で状態を共有しないようにする。

`dist/index.js?case=...`のように公開入口のURLだけを変えても、その先で再exportするgeneratorモジュールまで新しくなるとは限らない。この方法を状態リセットの保証として使ってはならない。

### 3.2 モックの境界

乱数モックはテスト専用のプロセス内で`crypto.randomFillSync`を差し替え、`syncBuiltinESMExports()`を呼んでから公開entryをimportする方法を使える。元の関数は保存し、`finally`で必ず復元し、復元後も`syncBuiltinESMExports()`を呼ぶ。

```js
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';

const originalFill = crypto.randomFillSync;

try {
  crypto.randomFillSync = (buffer) => {
    // シナリオに応じて全バイトを充填するか、指定の例外を投げる。
    buffer.fill(0);
    return buffer;
  };
  syncBuiltinESMExports();

  // このプロセスで初めてimportする。
  const { fastUUID } = await import('../dist/index.js');
  // シナリオのassertを実行する。
} finally {
  crypto.randomFillSync = originalFill;
  syncBuiltinESMExports();
}
```

これはテストプロセス内だけの操作である。本番実装は組み込みAPIを書き換えてはならない。モックは呼び出し回数・渡されたBufferの長さ・失敗回数を記録し、想定した経路が実際に使われたことをassertする。

### 3.3 独立した期待値を使う

テストの参照変換は、本番の数値LUTやDataView書き込みをコピーして作ってはならない。たとえば既知の16バイト列を複製し、version/variantを設定し、`Buffer.toString('hex')`で得た32桁を規定位置で区切る方法を使用できる。

少なくともT-03は手書きの期待文字列を含め、参照関数自体の誤りが全テストへ伝播することを避ける。出力のデコードも、本番の逆実装を丸写しせず、ハイフン除去と独立した16進数デコードなどで確認する。

## 4. 必須テスト一覧

| ID | 対象 | 合格条件の要点 |
| --- | --- | --- |
| T-01 | 公開API | 公開named exportが`fastUUID`だけで、同期的にstringを返す |
| T-02 | 形式 | 36文字、小文字、ハイフン、version、variantが一致する |
| T-03 | 既知vector | 手書き期待値を含む既知入力と完全一致する |
| T-04 | 全256バイト×16位置 | 4,096組の入力位置・値で正しい文字列になる |
| T-05 | 非固定122ビット | 固定6ビット以外の全ビットを保持する |
| T-06 | lazy初期化 | import時の乱数取得0回、初回生成時1回 |
| T-07 | 補充境界 | 4,096件単位の消費と補充回数が正しい |
| T-08 | 初回失敗 | 出力せずに失敗し、次回は補充から再試行する |
| T-09 | 部分書込失敗 | 部分的・古い・未充填の乱数を払い出さない |
| T-10 | throwの同一性 | 元の例外オブジェクトをそのまま伝播する |
| T-11 | 過去の文字列 | 後続生成・補充後も返却済み文字列が変わらない |
| T-12 | 非ゼロbyteOffset | 出力領域だけを書き、前後の領域を破壊しない |
| T-13 | worker隔離 | workerごとの状態と補充回数が独立する |
| T-14 | packed artifact | 実際のtarballから実行・型解決でき、公開範囲が一致する |
| T-15 | 型 | 公開シグネチャと誤用のコンパイルエラーが一致する |
| T-16 | 禁止副作用 | I/O・タイマー・ログ・外部状態変更等を行わない |
| T-17 | 実乱数smoke | 実乱数で生成した標本の形式・versionが正しい |
| T-18 | 禁止RNG | 禁止乱数源を使わず、乱数失敗時に代替出力しない |

## 5. API・形式・変換の詳細

### T-01: 公開API

公開モジュールのexport名を列挙し、`['fastUUID']`と一致することを確認する。default exportやテスト用exportを許容しない。`typeof fastUUID === 'function'`、呼び出し結果の`typeof`が`'string'`であることをassertする。

引数のJavaScript実行時チェックは要求しない。引数なしという契約は公開型とT-15で検証する。関数の`.length`だけをAPIの正しさの根拠にしてはならない。

### T-02: UUID v4の形式

次の正規表現と、長さ・固定位置を検証する。大文字を許可する`i`フラグは付けない。

```js
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
```

長さは36、ハイフンのindexは8・13・18・23、version文字のindexは14で`4`、variant文字のindexは19で`8`・`9`・`a`・`b`のいずれかとする。indexはすべて0始まりである。

### T-03: 手書きの既知vector

次の3組を最低限含める。入力はversion/variant設定前の16バイトを16進数表記したものである。

| 入力32桁 | 期待するUUID文字列 |
| --- | --- |
| `00000000000000000000000000000000` | `00000000-0000-4000-8000-000000000000` |
| `ffffffffffffffffffffffffffffffff` | `ffffffff-ffff-4fff-bfff-ffffffffffff` |
| `00112233445566778899aabbccddeeff` | `00112233-4455-4677-8899-aabbccddeeff` |

全36文字を比較する。version・variantだけの検査では、他の位置の欠落や入れ替えを検出できない。

### T-04: 全256バイト×16位置

各バイト位置`p = 0..15`について、その位置の入力を`v = 0..255`の全値へ変えた合計4,096ケースを検証する。他の位置には既知の固定パターンを使う。各ケースの出力を独立した参照変換と完全比較する。

byte 6とbyte 8ではversion/variantのマスクを反映した期待値にする。値ごとに異なるUUIDになることは要求しない。固定ビットの違いだけであれば同じ出力になることが正しい。

### T-05: 122ビットの保持

基準となる16バイト入力に対し、128ビットを1ビットずつ反転したケースを作る。byte 6の上位4ビットとbyte 8の上位2ビットの合計6ビットは固定されるため、これらを反転しても出力は変わらないことを確認する。

それ以外の122ビットでは、デコードした出力の対応ビットだけが変わり、他のビットが変わらないことを確認する。このテストは変換処理による情報欠落を検出するものであり、乱数源の安全性や統計的な独立性を証明するものではない。

## 6. 初期化・補充・失敗の詳細

### T-06: lazy初期化

RNGの呼び出しを計数するモックをimport前に設定する。公開entryのimport完了時点で0回、最初の`fastUUID()`完了時点で1回であることをassertする。乱数取得へ渡されたBufferは65,536バイトでなければならない。

### T-07: 境界と消費順序

同じgeneratorを連続使用し、次の回数を確認する。

| 累計生成件数 | 累計補充回数 |
| ---: | ---: |
| 0 | 0 |
| 1 | 1 |
| 4,095 | 1 |
| 4,096 | 1 |
| 4,097 | 2 |
| 8,192 | 2 |
| 8,193 | 3 |

補充ごと・16バイトブロックごとに区別できる決定的パターンを使い、先頭・末尾・次プール先頭が正しい順で返ることも比較する。呼び出し回数だけでは、ブロックの重複消費やスキップを検出できない。

### T-08: 初回補充の失敗

初回のRNGが例外を投げ、2回目には既知データでプール全体を充填するモックを使う。1回目の`fastUUID()`は返り値を出さずthrowし、2回目はRNGを再呼び出しして、成功した充填データの先頭UUIDを返すことを確認する。

### T-09: 部分書込後の補充失敗

1回目の補充を成功させて4,096件を消費する。2回目の補充では、プールの一部を異なるパターンで上書きしてから例外を投げる。3回目はさらに別の既知データで全体を充填する。

4,097件目の試行はthrowし、部分的に書いたデータ・前プールのデータ・初期ゼロからUUIDを返してはならない。次の試行は3回目の充填データの先頭を返すことをassertする。

### T-10: 元の例外を伝播する

モック用の`const sentinel = new Error('test-rng-failure')`を用意し、RNGからそれをthrowする。呼び出し元が受け取る値が`sentinel`と厳密に同じ参照であることを確認する。文字列メッセージの一致だけでは不十分である。

本番実装による例外のラップ、置換、握りつぶし、内部での無期限リトライを許可しない。

## 7. メモリ・workerの詳細

### T-11: 返却済み文字列の保持

複数の生成結果を保存し、それぞれの期待値を別途保持する。その後少なくとも8,193件生成して補充を複数回発生させ、保存済みの全文字列が変わらないことを確認する。`typeof`と完全な内容を比較し、Bufferやviewを返す実装を通さない。

### T-12: 非ゼロbyteOffsetとガード領域

テスト専用プロセスで出力用Bufferの確保を制御し、より大きい基底Bufferの途中にある36バイトのviewを返す。viewの`byteOffset`は必ず非ゼロとする。前後の領域には識別用の固定値を置く。

採用済み実装の`Buffer.from(template, 'ascii')`を差し替える場合、UUIDテンプレートの確保だけを対象にし、その他の`Buffer.from`呼び出しは元の関数へ委譲する。テスト用の分岐が実際に1回使用されたことをassertし、使われなかったモックで成功扱いしてはならない。

生成結果を既知vectorと比較し、viewの前後のガード領域が変化していないことを確認する。これにより、DataView作成時の`byteOffset`省略や長さの誤りを検出する。モックは必ず復元する。

### T-13: workerごとの隔離

少なくとも2つのworkerを起動する。各workerで異なる決定的RNGモックを設定してから公開entryを読み込み、それぞれ4,097件生成する。各workerの先頭・境界前後の結果が自分の入力パターンに一致し、補充回数がそれぞれ2回であることを確認する。

モックが同じ値を返すためにUUIDが繰り返されることは、このテストの不合格理由にしない。目的は状態の隔離である。実乱数で複数workerの標本に重複がないことだけを、状態隔離の証明にしてはならない。

## 8. 配布物・型・副作用

### T-14: packed artifact

検証済みソースからビルドした後にtarballを作る。リポジトリから分離したconsumerへそのtarballをインストールし、パッケージ名でESM importしてUUIDを生成する。ソースやリポジトリの相対パスへのimportで代用してはならない。

実際のtarballの内容を列挙し、[07-packaging-ci.md](07-packaging-ci.md)の許可リストに一致すること、本番依存0件、公開entryと型定義のファイルが存在することを確認する。非公開サブパス・default export・CJS専用entryを意図せず提供していないことも確認する。

consumerから公開型が解決できることをT-15と組み合わせて確認する。リポジトリ側の開発依存や未配布ソースがたまたま解決される配置を避ける。

### T-15: 型テスト

`test-types/*.ts`からビルド済みの公開型定義を解決し、少なくとも次を検証する。

- 引数なしの呼び出し結果を`string`に代入できる。
- 引数を渡すとTypeScriptエラーになる。
- 結果を`Promise<string>`や`Buffer`へ代入するとTypeScriptエラーになる。
- default importや未定義のnamed exportがTypeScriptエラーになる。

負の型テストでは、理由付き`@ts-expect-error`のみを使用できる。

```ts
// import先は実際の公開パッケージ名・配布型を解決する設定にする。
const id: string = fastUUID();

// @ts-expect-error T-15: fastUUIDは引数を受け取らない。
fastUUID({});

// @ts-expect-error T-15: 戻り値はPromiseではなくstringである。
const pending: Promise<string> = fastUUID();
```

未使用変数のエラーとAPIの型エラーを混同しないよう、テスト変数は明示的に使用する。`@ts-ignore`、`any`、二重型アサーションでテストを通してはならない。

### T-16: 禁止する副作用

本番のimportと生成処理は、ネットワーク、ファイルI/O、タイマー、worker起動、ログ出力、環境変数による設定読取り、外部のグローバル状態変更を行ってはならない。privateな作業領域の確保と、生成時の暗号乱数取得は許可される。NodeのモジュールローダーやOSの乱数機構が内部で行う処理まで禁止する意味ではない。

lintによるimport・APIの制限とコードレビューを必須とし、必要な限定的spyを使ってimport時・生成時の想定外呼び出しを検出する。任意のJavaScriptの副作用がないことを、単純な文字列検索だけで証明したと記述してはならない。

### T-17: 実乱数スモークテスト

差し替えをしていない`randomFillSync`を使い、少なくとも20,000件生成する。全件についてT-02の形式とversionを検証し、標本内の重複を確認する。この件数は複数回のプール補充も通過する。

重複した場合は原因を調べ、単に再実行して成功を採用してはならない。一方、無重複だったことを「無衝突保証」「122ビットの安全性の証明」と表現してはならない。乱数の統計的p値や経験的な衝突率をリリースゲートにしない。

### T-18: 禁止RNGとフォールバック

本番importの乱数源が`node:crypto`の`randomFillSync`だけであることをlint・レビューで確認する。テスト専用プロセスでは`Math.random`など禁止する代替APIを呼ぶとthrowするようにし、初回生成と補充後の生成がそれらを呼ばずに成功することを確認する。

さらに`randomFillSync`を失敗させ、同じ例外が伝播し、UUIDが返らないことを確認する。標準`randomUUID`、時刻、カウンタ、固定値へのフォールバックは不合格とする。モックは`finally`で復元する。

## 9. カバレッジと合否

機能テストの全18 IDに加え、`src/index.ts`と`src/generator.ts`に対応する本番コードのbranch coverage 100%を補助gateとする。収集はビルド済みコードの実行から行い、dist/index.jsとdist/generator.jsを対象にする。srcとの一対一の対応を報告し、source mapは生成しない。行・分岐・関数のそれぞれ100%を求める。テスト、fixture、ベンチ、依存パッケージ、設定ファイルを母数へ混ぜない。

fresh processやworkerで実行した本番コードの測定も集約する。メインのテストプロセスだけを測って「対象ファイル0件」で100%と表示された場合は不合格とする。対象ファイルが存在し、実際に実行されたことをレポートで確認する。分岐のない再exportファイルは、分岐数0として明示してよいが、generatorを母数から外してはならない。

coverageの無視コメント、対象ファイルの除外、未測定値の100%への置換は禁止する。計測ツールの制約で正しく集計できない場合は「未計測」と記録し、gate成功とは扱わない。coverage 100%でもT-01〜T-18の省略は認めない。例外処理の正しさ、バイト配置、乱数品質はcoverageの数値だけでは分からない。

性能ベンチはcoverage・profiler・debuggerの負荷がない状態で別実行する。機能テスト内に「1件あたり何ns以下」のassertを入れてはならない。速度の判定は[06-performance.md](06-performance.md)に従う。

## 10. 失敗・未実行・フレークの扱い

- 必須テストの`skip`、`todo`、`.only`を残した状態で完成と報告してはならない。
- 失敗をcatchして正常終了に変える、ログだけ出して続行する、常に成功するassertへ置き換えることは禁止する。
- 子プロセスは終了コードと結果データを検査する。timeout、異常終了、結果欠落は成功ではない。
- 状態や順序に依存するフレークは原因を修正する。自動再試行の成功だけで隠してはならない。
- mock復元の漏れ、別テストのモジュールキャッシュ、並列実行による競合を優先して調査する。
- 未実行のNode系列・OS・型consumer検証を、他環境の成功から推測して通過扱いしてはならない。

## 11. テスト報告の必須項目

最終報告には、テストIDごとの実装先と結果、Node.js・OS・CPU architecture、実行コマンドと終了コード、実行件数・skip/todo件数、coverageの対象ファイルと分岐数、tarball検証結果、未実行項目と理由を含める。

採用コードからの差分を記録し、整形・コメント・消去される型注釈という許容範囲に収まり、check:approvedが成功することも確認する。採用コードをそのまま使っていても、最終的なビルド・公開entry・型定義・パッケージ設定を対象に検証を行う。過去の実測結果やスモークテストを、今回のパッケージの合格証拠として使い回してはならない。

## 12. 参照

- [Node.js: Test runner](https://nodejs.org/api/test.html)
- [Node.js: module.syncBuiltinESMExports](https://nodejs.org/api/module.html#modulesyncbuiltinesmexports)
- [Node.js: Worker threads](https://nodejs.org/api/worker_threads.html)
- [Node.js: BufferとbyteOffset](https://nodejs.org/api/buffer.html#bufbyteoffset)
- [Node.js: Packagesとexports](https://nodejs.org/api/packages.html)
- [TypeScript: TSConfig Reference](https://www.typescriptlang.org/tsconfig/)
- [RFC 9562: UUID Format](https://www.rfc-editor.org/rfc/rfc9562.html#section-4)
- [RFC 9562: UUID Version 4](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4)
