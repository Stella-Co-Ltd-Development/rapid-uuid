# 02. 公開API仕様

この文書は、実装LLMが追加の会話なしに公開APIと互換性を確定するための規範仕様である。MUSTは必須、MUST NOTは禁止を表す。製品要件は[01-requirements.md](01-requirements.md)、内部設計は[03-architecture.md](03-architecture.md)、実行環境の境界は[08-runtime-safety.md](08-runtime-safety.md)を参照する。

## 1. 製品と対応範囲

| 項目 | 採用方式の固定仕様 |
| --- | --- |
| 目的 | Node.js上で暗号学的乱数を用いたUUID v4文字列を同期生成する |
| 実装言語 | TypeScript |
| 配布物 | ビルド済みJavaScriptのESMとTypeScript型宣言 |
| 対応Node.js | `^22.24.0 || ^24.24.0 || ^26.15.0` |
| 実行時依存 | 外部npmパッケージ0件。Node.js組み込みモジュールを使用する |
| 公開エントリー | パッケージのルートのみ |
| 公開シンボル | named exportの `fastUUID` のみ |
| API | `fastUUID(): string` |
| パッケージ名 | `@replace-me/fast-uuid` は置換用の仮名。実在・取得済み・公開済みという意味ではない |

採用する生成方式は、[approved/fast-uuid.ts](../approved/fast-uuid.ts)に収録したベンチマーク済みの実装そのものである。LLMはこのファイルを最初に `src/generator.ts` へバイト単位でコピーし、その上でパッケージ、型宣言、検証、文書を整備する。旧来の文字列LUT方式から実装を始めたり、生成方式を再選定したりしてはならない。コピー後に許可する意味不変の変更は[03-architecture.md](03-architecture.md)と[04-coding-rules.md](04-coding-rules.md)で定める。

**API-001 — 対応環境：** 実装は上記Node.js範囲を対応対象とし、CIでは22・24・26の各対象メジャーを必須にする。`engines.node` とCI構成、README、型チェック対象を一致させる。対象外メジャーの偶然の動作を、保証された対応として説明してはならない。

同梱する既存の性能結果はNode.js 24.24.0での測定である。Node.js 22・26で同じ性能を測定済みと扱ってはならない。各メジャーでの機能・配布互換性の合格と、性能測定結果は別の証拠として記録する。

**API-002 — 配布形式：** ESMのみを提供する。CommonJS用ビルド、UMD、ブラウザー用バンドル、Bun/Deno用エントリー、polyfillを追加してはならない。利用者はTypeScriptのソースを直接実行する必要がなく、配布済みJavaScriptをimportできなければならない。

Node.jsの一部バージョンがESMを `require()` できる場合でも、この製品のCommonJS対応契約には含めない。

## 2. 唯一の公開関数

```ts
export declare function fastUUID(): string;
```

**API-003 — シグネチャ：** 引数は0個、戻り値はプリミティブの `string` とする。同期関数であり、Promise、Buffer、Uint8Array、文字列ラッパー、独自IDクラスを返してはならない。overload、型パラメーター、UUIDのブランド型を追加してはならない。

**API-004 — 利用例：** 公開する使用例はnamed importを使う。以下のパッケージ名は仮名であり、正式名の決定後に一括置換する。

```ts
import { fastUUID } from '@replace-me/fast-uuid';

const id: string = fastUUID();
```

`default export`、`v4` や `uuid` などの別名export、クラス、factory、設定オブジェクトは本仕様のAPIではない。利便性を理由に追加してはならない。

### 2.1 引数の扱い

**API-005 — 引数：** TypeScriptの型宣言は引数を受け付けない。型テストでは引数付き呼び出しがコンパイルエラーになることを確認する。

```ts
fastUUID(); // 正しい呼び出し

// 型テスト内でのみ使用する期待エラー例
// @ts-expect-error 引数を受け付けない
fastUUID({});
```

JavaScriptから余剰引数を渡された場合は、通常のJavaScript関数と同様に無視する。引数を読んだり、引数の個数を検証したりする処理をホットパスへ追加してはならない。余剰引数をRNG、seed、設定、出力バッファなどとして解釈してはならない。

### 2.2 戻り値の契約

**API-006 — 形式：** 成功時の戻り値は、次の正規表現に一致する36文字の小文字ASCII文字列とする。

```text
^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$
```

| 項目 | 必須条件 |
| --- | --- |
| 全長 | 36文字 |
| グループ長 | 8-4-4-4-12 |
| ハイフン位置 | 0始まりで8、13、18、23 |
| version | 0始まりで14文字目が `4` |
| variant | 0始まりで19文字目が `8`、`9`、`a`、`b` のいずれか |
| 文字種 | `0`～`9`、`a`～`f`、`-` のみ |
| 接頭辞・囲み | `urn:uuid:`、波括弧、空白、改行を付けない |

**API-007 — ランダム性の保持：** 16バイトの暗号乱数からversionの4ビットとvariantの2ビットだけを固定し、残り122ビットをそのまま出力へ写す。時刻、ホスト識別子、連番を埋め込んではならない。乱数の分布を変更する再抽選や値の置換も行わない。

**API-008 — 返却値の独立性：** 内部の作業用Bufferを再利用しても、既に返した文字列は、後続の生成やプール補充によって変化してはならない。呼び出し元へ内部Bufferの参照を返してはならない。

### 2.3 一意性の表現

**API-009 — 保証の限界：** 新しい呼び出しでは未使用の乱数区間を消費する。しかし、異なる呼び出しで文字列が絶対に一致しないとは保証しない。UUID v4の衝突確率はゼロではない。README、JSDoc、テスト名、リリース説明で「衝突しない」「必ず一意」と断定してはならない。

乱数入力が全ゼロだった場合の正しい出力は、次のとおりである。

```text
00000000-0000-4000-8000-000000000000
```

この値はnil UUIDではない。全ゼロ入力や全255入力は決定的テストで使用し、実装が勝手に拒否・再抽選・別値へ変換しないことを確認する。「未補充のゼロ初期化領域を使わない」という内部要件と、「乱数源が返した値にゼロを含めてはならない」という誤った要件を混同してはならない。

## 3. エラー契約

**API-010 — 乱数補充の失敗：** `randomFillSync` が例外を投げた場合、同じ例外を同期的に呼び出し元へ伝える。独自例外へラップしない。文字列、`undefined`、nil UUID、前回のUUIDなどを代替結果として返してはならない。自動的な内部リトライも追加しない。

**API-011 — 失敗後の再呼び出し：** 補充失敗後はプールを未使用可能な状態に保ち、次回の `fastUUID()` 呼び出しで再度プール全体の補充を試みる。補充の途中で一部バイトが変更されてから例外になった場合も同じである。状態遷移は[03-architecture.md](03-architecture.md)で定義する。

**API-012 — その他の例外：** メモリ確保、文字列化その他の予期しない処理が失敗した場合も、成功したような結果を作らない。既に予約した乱数区間を巻き戻して再利用してはならない。失敗により区間を消費して捨てることは許容される。

エラー文言やNode.js内部のエラー型・コードを、このライブラリ独自の安定APIとして固定してはならない。安定した契約は「成功時はUUID文字列、失敗時は同期例外」「乱数補充例外は同一オブジェクトを伝播」の範囲とする。

## 4. exportとファイル境界

**API-013 — エントリー：** `src/index.ts` は公開関数の再exportだけを行う。

```ts
export { fastUUID } from './generator.js';
```

乱数プール、カーソル、LUT、出力Buffer、DataViewはすべて `src/generator.ts` のprivateなモジュール状態とする。`src/index.ts` で状態を作り直してはならない。

**API-014 — 公開パス：** `package.json` の `exports` はルート `.` のみを公開する。型宣言とESMの参照先は実際の配布ファイルに一致させる。

```json
{
  "type": "module",
  "engines": {
    "node": "^22.24.0 || ^24.24.0 || ^26.15.0"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  }
}
```

この抜粋はAPI境界の指定であり、完成した `package.json` 全体ではない。内部モジュール、テスト、ベンチ、`package.json` 自体へのsubpath exportを追加してはならない。テストが内部実装へアクセスする必要がある場合でも、製品の `exports` を拡張せず、[05-testing.md](05-testing.md)の方式に従う。

## 5. 本仕様に追加しないAPI

**API-015 — 拡張の禁止：** 以下は本仕様のスコープ外であり、LLMの判断で追加してはならない。

- RNGの差し替え、seed指定、決定的UUID生成。
- プールのreset、refill、clear、サイズ変更、統計取得。
- BufferやUint8Arrayへの直接出力、バッチ生成、ストリーム、非同期生成。
- UUID v1・v3・v5・v6・v7・v8、ULIDなど別形式。
- parse、validate、stringify、比較、時刻抽出などの汎用UUID機能。
- ブラウザー用fallback、`Math.random` fallback、ネイティブアドオン、WASM。

別案を提案する場合は、未採用案として理由・影響を成果物へ分けて記録する。本実装タスクのコードへ適用してはならない。実装を進めるために規範要件を黙って緩めたり、採用済みの生成方式を別方式へ置き換えたりしてはならない。

## 6. 公開品質と受入条件

**API-016 — 配布契約の確認：** 生成したnpm tarballを空の利用側ディレクトリへインストールし、ルートからのnamed import、実行結果、TypeScript型解決を検証する。ソースツリー内の相対importだけが成功しても、公開APIの合格とはしない。

**API-017 — 性能表現：** 性能は[06-performance.md](06-performance.md)に従って評価する。固定のns/件、倍率、全環境で標準より高速というhard SLAを公開APIの契約に含めない。

**API-018 — 公開作業の境界：** 仮名を使ったローカル実装・テスト・`npm pack` は可能だが、公開レジストリへのpublish、パッケージ名の所有確認、ライセンスの最終選択は別スコープである。この仕様ZIPを受け取ったことだけをpublishの指示として扱ってはならない。

## 7. 参照

- [RFC 9562 §4 UUID Format、§5.4 UUID Version 4](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4)
- [RFC 9562 §6.8 Global and Local Uniqueness、§6.9 Unguessability](https://www.rfc-editor.org/rfc/rfc9562.html#section-6.8)
- [Node.js Crypto](https://nodejs.org/api/crypto.html)
- [Node.js Packages — Package entry points](https://nodejs.org/api/packages.html#package-entry-points)

Node.js対応範囲、ESM専用、公開シンボル数は本プロジェクトの設計判断であり、参照仕様がそれらを要求しているという意味ではない。
