# 仕様パック自体の検証記録

確認日：2026-12-17（日本時間）。対象はこの仕様パック、採用コード、設定テンプレートです。今後実装するライブラリのG-01〜G-10が完了したという報告ではありません。

## 実施した確認

| 対象 | 結果 | 内容 |
| --- | --- | --- |
| 採用コード | PASS | 以前の実測で使用したファイルとSHA-256が一致 |
| 方式の固定 | PASS | approvedを開始点にし、旧案からの段階開発や方式再選定を行わない指示へ統一 |
| 要件追跡 | PASS | 要件39件のIDが一意。テスト18 ID・ゲート10 IDへの参照が有効 |
| テンプレート導入 | PASS | 別の小さい検証用プロジェクトへ展開し、固定版の依存を導入 |
| TypeScript | PASS | 採用コードと公開型fixtureをstrict設定でbuild/typecheck。skipLibCheck=false |
| ESLint | PASS | 採用コード、再export、型fixture、スクリプト・設定で型情報付きlintが成功 |
| 同値検査の肯定例 | PASS | 元の採用コード、および設定どおりの整形・コメント追加がcheck-approvedを通過 |
| 同値検査の否定例 | PASS | プール容量4096→2048の変更をcheck-approvedが拒否 |
| 既知vector | PASS | 同梱した8種類の決定的入力が、ビルドした採用コードの出力と一致 |
| 文書の整合性 | PASS | 配布形式・対応範囲・識別子変更禁止・補充世代・coverage・build順序を横断確認 |
| ZIP構造 | PASS | 作成時に相対リンク・JSON・manifest/hash・CRCを確認 |

## テンプレート確認環境

Node.js v24.24.0 / Linux x64。TypeScript 5.9.3、ESLint 10.17.0、@eslint/js 10.0.1、typescript-eslint 8.76.0、@types/node 22.19.0、Prettier 3.6.2。最終的な依存解決はtemplates/project/package-lock.jsonに固定しています。

## この段階で実施していないこと

- 完成したライブラリ全体の18項目の実装・テスト。
- Node.js 22/26、Windows、macOSの互換性試験。
- 新しいnpm tarballのconsumer検証と、性能受入G-10。
- 今回のドキュメント作成を目的とした性能の再測定。
- npm等への公開。

これらは実装LLMが仕様に従って行い、IMPLEMENTATION_REPORT.mdへ証拠を残す対象です。reference/benchmarkの過去の実測と、この仕様パックの検証を混同しないでください。
