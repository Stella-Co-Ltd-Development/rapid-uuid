# 実装タスク

方式は採用済みである。最初からapprovedを使用して次を完了する。

- [x] 仕様を読み、project-policyとユーザー追加指示を確認する。
- [x] このパックをプロジェクトのspecificationへ保持する。
- [x] approved/fast-uuid.tsをsrc/generator.tsへコピーする。
- [x] src/index.tsへnamed re-exportを書く。
- [x] templates/projectの設定を導入し、lockfileを生成する。
- [x] check:approvedを通す。approved側は変更しない。
- [x] clean/test runner/pack検査/benchスクリプトを実装する。
- [x] T-01〜T-18を実装し、実行する。
- [x] format/lint/typecheck/build/coverageを通す。
- [x] clean buildを2回行いdist hashを比較する。
- [x] npm packの実物をconsumerへ入れて動作と型を検証する。
- [x] 対応環境のCIを用意し、結果を記録する。
- [x] ビルド済みコードを同環境で新規ベンチし、生データを保存する。
- [x] README/CHANGELOG/実装報告書を完成させる。
- [x] G-01〜G-10の状態と証拠を示す。
- [x] ソース、tarball、ログ、性能結果を返す。npm公開は行わない。
