# 高速UUID v4ライブラリ — LLM実装用仕様パック

仕様版 **1.0.0** / 作成日 **2026-12-17（日本時間）**

このZIPは、Node.js / TypeScriptで高速UUID v4ライブラリを実装するための仕様書一式です。完成した配布ライブラリではありません。実装LLMは、このフォルダだけから要件・設計・禁止事項・テスト・性能評価・完了条件を把握できます。

## 最初に読むもの

1. [実装LLMへの指示](IMPLEMENTATION_PROMPT.md)を依頼文として使用する。
2. [作業規則](AGENTS.md)と[要件定義](docs/01-requirements.md)を読む。
3. [機械可読ポリシー](spec/project-policy.json)を確認する。
4. `docs/02`〜`docs/12`を番号順に読む。参照コードより先に規範文書を読む。
5. [タスク一覧](IMPLEMENTATION_TASKS.md)の順番で実装し、[完了報告テンプレート](templates/completion-report.md)を埋める。

## ベンチマーク済み実装を、そのまま出発点にする

[approved/fast-uuid.ts](approved/fast-uuid.ts) がユーザーの選択した実装基準です。まずこのファイルを `src/generator.ts` へコピーし、その周囲に公開エントリー、型定義、テスト、ビルド、CI、配布設定を整えます。方式選定をやり直したり、旧文字列LUT方式から段階的に最適化したりする工程は設けません。

意味を変えないフォーマット・コメント・型注釈の整備を許します。実装基準とコメント除去後の生成JavaScriptが一致することを自動検査します。プール、配列の型、16個の書込み、マスク、カーソル更新順、latin1変換を固定します。

## 固定仕様

| 項目 | 決定 |
| --- | --- |
| 公開API | named export `fastUUID(): string` の1つ |
| UUID | v4、小文字の正準36文字、暗号乱数を使用 |
| 方式 | 4,096 UUID分の乱数プール＋256要素の数値LUT＋36バイトBufferへの直接書込み |
| 乱数 | `node:crypto.randomFillSync`、初回/枯渇後に同期補充 |
| 配布 | ESM JavaScript＋型定義、実行時依存0件 |
| 対応Node.js | 22.24.0以上の22系、24.24.0以上の24系、26.15.0以上の26系 |
| 対応するTS利用者 | TypeScript 5.9.3以上 |
| 対象外 | ブラウザ、専用CJSビルド、v7、batch/async/binary API、任意snapshot復元 |

対応範囲・配布形式・数値性能目標は、この仕様パックで置いた**設計上の既定値**です。ユーザーが個別に指定した事実とは区別します。既存実測はNode.js 24.24.0の1環境のみで、22/26の互換性を検証済みと主張していません。実装後のCIで確認します。

## 文書一覧

| 文書 | 内容 |
| --- | --- |
| [01 要件](docs/01-requirements.md) | スコープ、規範語、要件ID、受入対応 |
| [02 API](docs/02-public-api.md) | 型・例外・利用例・公開範囲 |
| [03 設計](docs/03-architecture.md) | 状態遷移、バイト対応、不変条件 |
| [04 コーディング規則](docs/04-coding-rules.md) | 厳格TS/lint、限定例外、禁止事項 |
| [05 テスト](docs/05-testing.md) | 18件の具体的なテスト仕様 |
| [06 性能](docs/06-performance.md) | 再現手順、相対基準、データ形式 |
| [07 配布・CI](docs/07-packaging-ci.md) | 構成、npm scripts、tarball検証、対応環境 |
| [08 実行時の安全性](docs/08-runtime-safety.md) | 乱数失敗・並行利用・復元の限界 |
| [09 実装計画](docs/09-implementation-plan.md) | 順序、成果物、変更判断 |
| [10 完了条件](docs/10-definition-of-done.md) | 10品質ゲート、状態、証拠 |
| [11 設計判断](docs/11-decisions.md) | 採用理由、非採用案、公開時の未決事項 |
| [12 根拠・参考値](docs/12-evidence-and-sources.md) | 一次資料と過去ベンチの位置付け |

`templates/` は実装時にコピー・完成させる設定と報告書です。`approved/` は実装する関数そのものです。`reference/` は比較用の旧案と測定の記録です。採用する関数は完成した実装基準ですが、ライブラリとしての配布・テスト・CIは別途整備します。

## 未確定でも実装を止めない項目

パッケージ名は `@replace-me/fast-uuid`、バージョンは `0.0.0`、`private: true`、ライセンス欄は `UNLICENSED` を仮置きします。実装・テスト・ローカル `npm pack` は進められます。正式な公開名、ライセンス、著作権者、レジストリ、公開権限の確定は公開作業の段階に残します。

## 完全性と制限

[MANIFEST.json](MANIFEST.json)と[CHECKSUMS.sha256](CHECKSUMS.sha256)に文書・テンプレート・参照資料のサイズとSHA-256を収録します。これは内容確認用のチェックサムで、署名や第三者認証ではありません。

LLMは文書を上記の順に分割して読めます。lockfileと過去の全生データを最初からすべて会話へ展開する必要はありません。先に規範文書と採用コードを読み、検証・再実行時に該当データを参照してください。

このパックにはユーザー固有のレジストリ認証、秘密情報、node_modules、公開済みnpmパッケージ本体を同梱しません。過去ベンチのlockfileから依存を再取得できます。
