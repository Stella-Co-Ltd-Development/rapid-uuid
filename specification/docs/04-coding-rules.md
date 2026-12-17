# 04. コーディング規約

## 1. 目的と規範用語

本書は、Node.js用の高速UUID v4ライブラリを実装するLLMとレビュー担当者が守る規約である。MUSTは必須、MUST NOTは禁止、SHOULDは理由を記録した場合に限り例外を認める推奨を表す。本書のMUSTを満たさない実装を「完成」と報告してはならない。

実装は、ベンチマーク済みの採用コード[approved/fast-uuid.ts](../approved/fast-uuid.ts)を`src/generator.ts`へコピーするところから開始する。文字列LUTを連結する旧案から段階開発することや、別アルゴリズムの選定をやり直すことは禁止する。許可する差分は、整形、JSDoc・説明コメント、消去される型注釈の整備に限る。check:approvedでコメント除去後の生成JavaScriptを一致させる。公開名だけでなく内部名・演算・引数・順序も変更しない。

アルゴリズムと不変条件は[03-architecture.md](03-architecture.md)、検証方法は[05-testing.md](05-testing.md)、性能評価は[06-performance.md](06-performance.md)、配布・CIは[07-packaging-ci.md](07-packaging-ci.md)と併用する。規約を緩めて測定値やテストを通すことは禁止する。矛盾を見つけた場合は、該当箇所と影響を実装報告に記録し、仕様を勝手に書き換えて解消してはならない。

## 2. 実装範囲

| 項目 | 必須方針 |
| --- | --- |
| 対応Node.js | `^22.24.0 || ^24.24.0 || ^26.15.0`。この3系列をCI対象とする |
| モジュール形式 | ESMのみ。CommonJS用の別ビルドや`require`用exportを追加しない |
| 公開API | named exportの`fastUUID(): string`のみ |
| 公開入口 | ビルド済み`dist/index.js`とその型定義をpackage exportsで提供する |
| 本番依存 | 0件。Node.js組み込みAPIを使用する |
| 実装言語 | `src/`はTypeScript。利用者にはビルド済みJavaScriptを配布する |
| 採用方式 | 64 KiBの乱数プール、512バイトの数値LUT、16箇所のDataView書き込み、最後に`latin1`で文字列化 |
| テスト | `node:test`を使用する`test/*.test.mjs`。ビルド済み`dist/`を検証する |
| 型テスト | `test-types/*.ts`。ビルド済みの公開型定義を検証する |
| ベンチ・補助スクリプト | `scripts/`の`.mjs`を許可する |

既存の性能実測はNode.js 24.24.0の一環境に限られる。対応範囲に記載したことを理由に、Node.js 22・26で検証済み、または同じ速度倍率が得られると記述してはならない。実装時に各対象でCIを実行して結果を記録する。

## 3. ファイルの責務

### CR-01: 公開入口を薄く保つ

`src/index.ts`は次の再exportだけを担う。初期化、ラッパー関数、オプション処理、別名exportを加えてはならない。

```ts
export { fastUUID } from './generator.js';
```

TypeScriptソース内でも相対importは配布後に解決される`.js`拡張子を使う。ビルド成果物を直接編集してはならない。

### CR-02: hot pathと状態を一箇所に閉じ込める

`src/generator.ts`に`fastUUID()`、乱数プール、カーソル、数値LUT、出力Buffer、DataViewを置く。これらの状態はモジュールprivateとし、公開API・getter・テスト用exportを通じて外部へ渡してはならない。

`globalThis`への状態保存、プロトタイプ変更、共有メモリ、環境変数による設定切替は禁止する。複数workerの状態を共有する仕組みを作ってはならない。

### CR-03: 機能を追加しない

次をこの仕様の対象ライブラリへ追加してはならない。

- RNGやseedの注入、プールサイズ指定、reset、統計取得の公開API。
- UUID v1/v3/v5/v7/v8、短縮ID、バイナリ返却、UUIDのparse/validate。
- default export、別名関数、クラス、factory、非同期版。
- ブラウザ対応、ネイティブアドオン、WASM、Redis、workerへの生成委譲。

テスト容易性を理由に公開APIを拡張してはならない。テストはプロセス隔離と組み込みAPIの限定的な差し替えを利用する。

## 4. TypeScriptの厳格設定

### CR-04: 型チェックを弱めない

少なくとも次の設定を有効にする。ビルド設定と型テスト設定に分ける場合も、厳格性を下げてはならない。

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "useUnknownInCatchVariables": true,
    "forceConsistentCasingInFileNames": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": false,
    "noEmitOnError": true,
    "declaration": true,
    "types": ["node"]
  }
}
```

`outDir`、`rootDir`、型テストの`noEmit`などの用途別設定は配布・CI仕様に従う。依存する型定義との不整合が発生しても、`skipLibCheck: true`へ変更して隠してはならない。対応する開発依存バージョンや設定を修正し、差分を説明する。

### CR-05: 型安全性を迂回しない

本番コードでは、明示的な`any`、`@ts-ignore`、`@ts-nocheck`、根拠のない型アサーション、`as unknown as T`による二重変換を禁止する。公開関数の戻り値型は`string`と明記する。

`@ts-expect-error`は`test-types/*.ts`の負の型テストだけに許可する。期待するエラーを示すテストIDと理由を同じコメントへ記載する。`src/`では使用禁止とする。使用しない型エラー抑制コメントも失敗として扱う。

### CR-06: non-null assertionの限定例外

non-null assertionの`!`は原則禁止する。ただし`src/generator.ts`における固定プールと固定LUTの配列参照に限り、次の不変条件を設計とテストで裏付けたうえで使用できる。

1. 乱数プールは65,536バイトで、カーソルは16バイト刻みに進む。
2. 読み出し開始位置は補充後の`0`から`65,520`までである。
3. 各UUIDは開始位置から`0`〜`15`の範囲だけを読む。
4. バイト値とversion/variant適用後の値は常に`0`〜`255`である。
5. 数値LUTは256要素で全要素を初期化済みである。

例として、次の内側・外側の`!`はこの例外に含まれる。

```ts
view.setUint16(0, asciiPair[randomBytes[i]!]!);
view.setUint16(14, asciiPair[(randomBytes[i + 6]! & 0x0f) | 0x40]!);
```

この例外を、オプション値、外部入力、Promiseの結果、未検証のオブジェクトへ広げてはならない。範囲外を`?? 0`や`|| 0`で埋めることも禁止する。`!`は実行時検証を行わないため、境界テストを省略してよい理由にはならない。

## 5. ESLintとスタイル

### CR-07: 型情報を使ったlintを必須にする

ESLintとtypescript-eslintの型情報を使うstrict系構成を採用し、`src/**/*.ts`と`test-types/**/*.ts`に適用する。JSテストと`.mjs`スクリプトには対応するJS用設定を適用する。ツールのバージョンとlockfileを固定する。

必須の検査には、明示的`any`、unsafeな代入・引数・呼び出し・戻り値、未処理Promise、不要な型アサーション、不要な抑制コメント、未使用変数を含める。lintはwarningを許容せず終了コードで判定する。

non-null assertionのルール例外は`src/generator.ts`だけ、理由付き`@ts-expect-error`の例外は`test-types/*.ts`だけに限定する。ファイル全体の`eslint-disable`、規約違反を黙認する任意のinline disable、CIからlintを外す変更は禁止する。

### CR-08: 表記を統一する

- インデントはスペース2文字、文字列は原則シングルクォート、文末セミコロンを使う。
- 再代入しない束縛は`const`とする。`let`はカーソル・初期化ループなど実際に再代入する箇所に限る。
- 関数・変数はcamelCase、数値定数はUPPER_SNAKE_CASEを基本とする。採用コードの識別子を優先し、命名整理のために変更しない。
- 組み込みモジュールのimportは`node:`プレフィックスを付ける。
- ユーザー入力を受けないAPIに、不要な引数検証や設定オブジェクトを追加しない。
- formatterの設定を固定し、手作業の例外ではなくチェックコマンドで整形を検証する。

## 6. 乱数・状態・例外処理

### CR-09: 乱数源を固定する

本番の乱数取得は`node:crypto`の`randomFillSync`だけを使用する。`Math.random()`、時刻、単調カウンタ、独自PRNG、固定値、生成済みUUIDの再利用へのフォールバックは禁止する。標準`randomUUID()`への委譲で指定アルゴリズムを置き換えてはならない。

乱数プールは初回呼び出し時に充填する。import時のLUTと作業領域の初期化は許可するが、import時に乱数を取得してはならない。LUTを初期化後に変更してはならない。

### CR-10: 補充の成功後に状態を更新する

補充時の順序は次のとおりとする。

```ts
if (cursor === randomBytes.length) {
  randomFillSync(randomBytes);
  cursor = 0;
}
```

補充に失敗した場合、カーソルは終端に残り、その呼び出しはUUIDを返さずに同じ例外を伝播する。次回はプール全体の補充を再度試みる。部分的にBufferが書き換えられてから例外が発生する場合も、部分充填データを使用してはならない。

例外をcatchしてログだけ出す、別の値を返す、新しい例外で包む、再試行を内部で無期限に行う、といった処理を加えてはならない。

### CR-11: Bufferの境界を保持する

DataViewは必ず出力Bufferの`buffer`、`byteOffset`、`byteLength`を使って作る。基底ArrayBufferの先頭が出力Bufferの先頭であると仮定してはならない。

```ts
const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
```

数値LUTは上位8ビットに1文字目、下位8ビットに2文字目のASCIIコードを置く。`setUint16`はこの並びに合うbig endianで使用する。既定のbig endianを使う場合は、その意図をコメントに残す。

返す値は`output.toString('latin1')`で作った文字列とする。出力Bufferそのものやそのviewを返してはならない。作業用Bufferの再利用によって返却済み文字列が変わらないことをテストする。

## 7. 性能に関する実装規約

### CR-12: hot pathを小さく保つ

1回の生成中に、作業用Array、Buffer、DataView、オプションオブジェクト、クロージャを新しく作ってはならない。返す文字列の作成は必要な処理として許可する。実行エンジン内部も含めた「ゼロアロケーション」や「必ず文字列1個だけを割り当てる」といった保証は書かない。

同期関数内にPromise、`await`、タイマー、worker通信、ネットワーク・ファイルI/O、ログ出力を含めてはならない。メトリクス収集やベンチ用分岐を本番コードに埋め込んではならない。

### CR-13: 意図的な展開を許可する

16箇所の`setUint16`は採用済みコードどおり展開したまま維持する。一般的なDRY規則を理由に、汎用ループ・配列走査・コールバックへ置き換えてはならない。

version/variantのマスク、UUIDの固定サイズ、各出力offsetは仕様に直接対応する数値として使用を許可する。ただし対応表と境界テストを保つ。無関係な数値リテラルや、説明のないビット演算を増やしてはならない。

64 KiBの乱数プール、256要素・512バイトの数値LUT、16箇所の書き込み位置、lazyな補充、補充成功後のカーソル更新、`latin1`による文字列化を変更してはならない。大きな文字列LUT、文字列連結、`Buffer.toString('hex')`、別の乱数取得方式、プールサイズ変更への置換も禁止する。

性能評価は方式を選び直すためではなく、採用済みコードをライブラリ化した後に性能を損なっていないか確認するために行う。[06-performance.md](06-performance.md)に従って証拠を残す。アルゴリズムの変更が必要と判断した場合は、対象のコード・理由・影響を報告し、明示的な仕様変更がない状態で置換してはならない。

## 8. コメント・依存・変更報告

### CR-14: コメントは不変条件と理由を書く

コメントには、補充成功後にカーソルを更新する理由、配列参照の範囲、version/variant、DataViewのバイト順とoffset、返却文字列の独立性を記載する。コードの各行を言い換えるだけのコメントは避ける。

「衝突しない」「全環境で最速」「暗号学的安全性をテストで証明した」など、証拠や仕様を超える表現を使ってはならない。

### CR-15: 依存と生成物を管理する

本番依存を増やしてはならない。formatter・lint・型チェック・カバレッジ・比較用ライブラリは開発依存としてのみ扱い、バージョンをlockfileで固定する。開発依存のAPIを本番コードからimportしてはならない。

配布物はソースから再生成できる状態にする。テスト結果を通すために`dist/`だけを変更したり、生成済み型定義を手書きで修正したりしてはならない。

### CR-16: 完了報告を証拠に結び付ける

実装報告には、採用コードからの差分と各差分が許容変更に収まる理由、公開範囲、対応したテストID、実行コマンドと終了結果、性能測定の環境と生データ、未実行事項、規約例外の使用箇所を含める。「テスト済み」だけの報告は不可とする。未実行のCI系列や測定を成功扱いしてはならない。

## 9. レビュー時の確認表

- [ ] 公開APIはnamed `fastUUID(): string`だけで、`src/index.ts`は再exportだけである。
- [ ] 採用コードを起点にしており、方式の置換や旧案からの段階開発を行っていない。
- [ ] 本番依存0件、ESMのみ、指定のNode.js対応範囲が一致している。
- [ ] strict設定と`skipLibCheck: false`を維持している。
- [ ] `!`は許可されたファイルと境界保証付きの配列参照だけで使っている。
- [ ] 禁止RNG、フォールバック、公開テスト用API、共有状態を追加していない。
- [ ] 乱数取得に失敗したときは出力せず、同じ例外を伝播する。
- [ ] DataViewのoffset・長さ・big endianが正しい。
- [ ] hot pathに作業領域の再確保や計測コードを入れていない。
- [ ] ビルド済み配布物と型定義を検証している。
- [ ] 未実行・不合格・性能の限界を隠していない。

## 10. 参照

- [TypeScript: noUncheckedIndexedAccess](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html)
- [TypeScript: TSConfig Reference](https://www.typescriptlang.org/tsconfig/)
- [TypeScript: non-null assertion](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#non-null-assertion-operator-postfix-)
- [typescript-eslint: Shared Configs](https://typescript-eslint.io/users/configs/)
- [Node.js: Packages](https://nodejs.org/api/packages.html)
- [Node.js: Buffer](https://nodejs.org/api/buffer.html)
- [RFC 9562: UUID Version 4](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4)
