# 実装タスク

方式は採用済みである。最初からapprovedを使用して次を完了する。

- [ ] 仕様を読み、project-policyとユーザー追加指示を確認する。
- [ ] このパックをプロジェクトのspecificationへ保持する。
- [ ] approved/fast-uuid.tsをsrc/generator.tsへコピーする。
- [ ] src/index.tsへnamed re-exportを書く。
- [ ] templates/projectの設定を導入し、lockfileを生成する。
- [ ] check:approvedを通す。approved側は変更しない。
- [ ] clean/test runner/pack検査/benchスクリプトを実装する。
- [ ] T-01〜T-18を実装し、実行する。
- [ ] format/lint/typecheck/build/coverageを通す。
- [ ] clean buildを2回行いdist hashを比較する。
- [ ] npm packの実物をconsumerへ入れて動作と型を検証する。
- [ ] 対応環境のCIを用意し、結果を記録する。
- [ ] ビルド済みコードを同環境で新規ベンチし、生データを保存する。
- [ ] README/CHANGELOG/実装報告書を完成させる。
- [ ] G-01〜G-10の状態と証拠を示す。
- [ ] ソース、tarball、ログ、性能結果を返す。npm公開は行わない。
