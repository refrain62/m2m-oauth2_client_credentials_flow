# M2M OAuth2 Client Credentials Flow Minimal Sample

このプロジェクトは、サービスBを唯一の認可サーバー（Issuer）とし、サービスAとサービスBの間で双方向にセキュアな通信を行う最小構成のサンプルです。

## 認証フロー

### 1. サービスA -> サービスB (標準的な OAuth2 フロー)

サービスAが「クライアント」として、サービスBのトークンエンドポイントからトークンを取得し、リソースにアクセスします。

```mermaid
sequenceDiagram
    participant A as Service A (Client)
    participant B_Auth as Service B (Auth Server)
    participant B_Res as Service B (Resource Server)

    Note over A, B_Auth: トークンの取得
    A->>B_Auth: POST /token (client_id, client_secret)
    B_Auth-->>A: 200 OK (access_token)

    Note over A, B_Res: リソースへのアクセス
    A->>B_Res: GET /api/b-resource (Authorization: Bearer token)

    Note right of B_Res: トークン検証 (Issuer, Audience, Signature)

    B_Res-->>A: 200 OK (Protected Data)
```

### 2. サービスB -> サービスA (自己発行フロー)

サービスBは自身が発行者であるため、トークンを自己署名してサービスAのリソースにアクセスします。

```mermaid
sequenceDiagram
    participant B as Service B (Issuer/Client)
    participant A as Service A (Resource Server)

    Note over B: 1. トークンの自己発行
    B->>B: JWT署名 (Issuer: service-b, Aud: service-a)

    Note over B, A: 2. リソースへのアクセス
    B->>A: GET /api/a-resource (Authorization: Bearer token)

    Note right of A: トークン検証 (Issuer: service-b, Audience: service-a)

    A-->>B: 200 OK (Protected Data)
```

## OpenAPI ベースの開発フロー

このプロジェクトでは OpenAPI 定義 (`docs/*.yaml`) を正として開発を進めています。

### 1. 型定義の自動生成
OpenAPI 定義から TypeScript の型を自動生成し、実装の整合性を保ちます。

```bash
# ルートディレクトリで実行
pnpm generate:types
```

生成された型は `service-*/types/openapi.ts` に出力されます。

### 2. モックサーバーの起動 (Prism)
実装が完了する前や、API のインターフェースのみを確認したい場合に Prism を使用してモックサーバーを起動できます。

```bash
# サービスAのモック (Port 3001)
pnpm mock:service-a

# サービスBのモック (Port 3000)
pnpm mock:service-b
```

### 3. 実装内のダミーデータの活用
各サービスには `mock-data.ts` が用意されており、開発中のレスポンスとして利用できます。
リクエスト時に以下のヘッダーを付与すると、ロジックをスキップしてダミーデータを返却する「モックモード」で動作します。

- **Header**: `x-mock-response: true`

## デプロイ環境 (ECS Fargate)

このプロジェクトは AWS ECS Fargate にデプロイされます。インフラ基盤（VPC, ECS Cluster, ALB, ECR等）は SRE チームによって Terraform で管理されています。

### 1. デプロイフロー

GitHub Actions を使用して、ブランチごとに対応する環境へデプロイを行います。

| ブランチ | デプロイ先環境 | 備考 |
| :--- | :--- | :--- |
| `main` | `production` | 本番環境 |
| `stg` | `staging` | 検証環境 |
| `exp` | `experimental` | 実験用環境 |

### 2. GitHub Actions によるデプロイ

各ブランチへの `push` 時に、以下のステップが自動実行されます：
1. **Build**: `service-a`, `service-b` の Docker イメージをビルド
2. **Push**: ビルドしたイメージを Amazon ECR へプッシュ
3. **Deploy**: `aws ecs update-service` を実行し、ECS サービスを強制再デプロイ

#### 手動デプロイ
GitHub Actions の UI から `workflow_dispatch` で実行可能です。
- **Environment**: `auto` (デフォルト) を選択するとブランチに応じた環境へ、明示的に環境を選択するとその環境へデプロイされます。

### 3. 事前準備 (GitHub Secrets)
各環境の `GitHub Environment` に以下の Secrets が設定されている必要があります：
- `AWS_ROLE_ARN`: デプロイ用 IAM ロール
- `ECR_REPOSITORY_A / B`: 各サービスの ECR リポジトリ名
- `ECS_CLUSTER_NAME`: ECS クラスタ名
- `ECS_SERVICE_NAME_A / B`: 各サービスの ECS サービス名

## 技術スタック

このプロジェクトでは以下の技術を使用しています。

- **Runtime**: [Node.js](https://nodejs.org/) (v20+)
- **Package Manager**: [pnpm](https://pnpm.io/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Web Framework**: [Fastify](https://www.fastify.io/) - 高速で低オーバーヘッドな Node.js Web フレームワーク
- **Security / JWT**: [jose](https://github.com/panva/jose) - JWT の署名、検証、暗号化のための軽量ライブラリ
- **API Definition**: [OpenAPI (Swagger) v3.0.3](https://www.openapis.org/)
- **Development Tools**:
  - [Prism](https://stoplight.io/open-source/prism) - OpenAPI 定義に基づくモックサーバー
  - [openapi-typescript](https://openapi-ts.pages.dev/) - OpenAPI 定義からの型生成
  - [ts-node](https://typestrong.org/ts-node/) - TypeScript の直接実行
  - [Vitest](https://vitest.dev/) - 高速なユニット/統合テストフレームワーク

## プロジェクト構成

- **service-b (Port 3000)**: 
  - 認可サーバー: トークンを発行 (`POST /token`)
  - リソースサーバー: トークンを検証してリソースを提供 (`GET /api/b-resource`)
  - クライアント: サービスAのAPIを呼び出す (`GET /api/call-a`)
- **service-a (Port 3001)**:
  - リソースサーバー: サービスBが発行したトークンを検証してリソースを提供 (`GET /api/a-resource`)
  - クライアント: サービスBのAPIを呼び出す (`GET /api/call-b`)

## 認証の仕組み

1. **共通鍵 (HS256)**: `.env` に定義された `SHARED_SECRET` を使用して署名と検証を行います。
2. **Issuer**: 常に `service-b` です。
3. **Audience (aud)**: トークンの宛先を明示し、不正なサービスへの使い回しを防ぎます。
   - `service-a` 宛のトークンは `aud: service-a`
   - `service-b` 宛のトークンは `aud: service-b`

## 実行方法

### 1. セットアップ
```bash
# service-a と service-b の両方で実行
pnpm install
```

### 2. サービスの起動
```bash
# ターミナル1 (Service B)
cd service-b
pnpm exec ts-node index.ts

# ターミナル2 (Service A)
cd service-a
pnpm exec ts-node index.ts
```

### 3. 双方向通信のテスト

#### シナリオ1: A -> B (AがBからトークンを取得してBを叩く)
```bash
curl http://localhost:3001/api/call-b
```

#### シナリオ2: B -> A (Bが自身でトークンを発行してAを叩く)
```bash
curl http://localhost:3000/api/call-a
```

## テスト結果の例

### A -> B の場合
```json
{
  "message": "Service A successfully called Service B!",
  "serviceBResponse": {
    "data": "Success! B-resource accessed.",
    "client": "service-a-client",
    "message": "Hello from Service B"
  }
}
```

### B -> A の場合
```json
{
  "message": "Service B successfully called Service A!",
  "serviceAResponse": {
    "data": "Success! A-resource accessed.",
    "client": "service-b-client",
    "message": "Hello from Service A"
  }
}
```
