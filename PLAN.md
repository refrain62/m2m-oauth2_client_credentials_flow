# M2M OAuth2 Client Credentials Flow - 実装プラン

## 1. プロジェクトセットアップ [x]
- [x] ディレクトリ構造の作成 (`service-a`, `service-b`)
- [x] 共通の `.env` ファイル作成
- [x] `pnpm init` および依存ライブラリのインストール (`fastify`, `jose`, `dotenv`, `typescript`, `ts-node`) ※ fetch は標準機能を使用

## 2. サービスB (Issuer & Resource & Client) の実装 [x]
- [x] `POST /token`: クライアント認証とトークン発行
- [x] `GET /api/b-resource`: 自サービスのリソース提供（検証あり）
- [x] `GET /api/call-a`: サービスAを呼び出すクライアント機能
- [x] 動作確認（単体）

## 3. サービスA (Resource & Client) の実装 [x]
- [x] `GET /api/a-resource`: 自サービスのリソース提供（Bのトークンを検証）
- [x] `GET /api/call-b`: サービスBを呼び出すクライアント機能
- [x] 動作確認（単体）

## 4. 双方向通信のテスト [x]
- [x] シナリオ1: A -> B (AがBからトークンを取得してBのAPIを叩く)
- [x] シナリオ2: B -> A (Bが自身でトークンを発行してAのAPIを叩く)
- [x] 異常系: 不正なトークン、期限切れトークンの検証

## 5. まとめとドキュメント作成 [x]
- [x] 実行手順の整理

## 6. OpenAPI とモックサーバーの導入 [x]
- [x] `docs/` 内の OpenAPI 定義 (YAML) の作成
- [x] `openapi-typescript` による型定義の自動生成
- [x] `Prism` によるモックサーバーの起動設定
- [x] `service-*/mock-data.ts` によるダミーデータの管理
- [x] `x-mock-response` ヘッダーによるモックモードの実装

## 7. ECS Fargate へのデプロイ環境整備 [x]
- [x] 各サービスの `Dockerfile` 作成 (マルチステージビルド)
- [x] `.dockerignore` および `.gitignore` の整備
- [x] GitHub Actions によるデプロイワークフロー (`deploy.yml`) の構築
- [x] ブランチ (`main`, `stg`, `exp`) と環境 (`prod`, `stg`, `exp`) のマッピング実装
- [x] 手動デプロイおよびオーバーライド機能の実装
