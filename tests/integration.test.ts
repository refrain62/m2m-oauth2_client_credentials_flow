import { describe, it, expect } from 'vitest';
import { SignJWT } from 'jose';
import * as dotenv from 'dotenv';
import path from 'path';

// .env ファイルから環境変数を読み込む
dotenv.config({ path: path.join(__dirname, '../.env') });

const SERVICE_A_URL = 'http://localhost:3001';
const SERVICE_B_URL = 'http://localhost:3000';
const SECRET = Buffer.from(process.env.SHARED_SECRET || 'default_secret_32_chars_minimum_length');

/**
 * M2M (Machine to Machine) OAuth2 統合テストスイート
 * 
 * このテストでは、サービスAとサービスBが互いに正しく認証・認可を行えるかを確認します。
 */
describe('M2M OAuth2 統合テスト', () => {
  
  /**
   * シナリオ: サービスAからサービスBへの呼び出し
   * 目的: サービスAが「クライアント」として動作し、サービスBから発行されたトークンを使って、
   *       サービスBの「リソース」にアクセスできることを確認する。
   */
  describe('認証フロー: サービスA -> サービスB', () => {
    it('サービスBからトークンを取得し、リソースにアクセスできること', async () => {
      
      // ステップ1: トークンの取得 (OAuth2 Client Credentials Flow)
      // サービスAの認証情報を使い、サービスBの /token エンドポイントにリクエストを送る
      const tokenResponse = await fetch(`${SERVICE_B_URL}/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.CLIENT_ID_A,
          client_secret: process.env.CLIENT_SECRET_A,
          grant_type: 'client_credentials'
        })
      });

      // ステータスコードが200(成功)であることを確認
      expect(tokenResponse.status).toBe(200);
      
      // レスポンスに access_token が含まれていることを確認
      const tokenData = await tokenResponse.json() as any;
      const token = tokenData.access_token;
      expect(token).toBeDefined();

      // ステップ2: 取得したトークンを使ってサービスBのリソースにアクセス
      // Authorization ヘッダーに 'Bearer <トークン>' の形式でセットする
      const resourceResponse = await fetch(`${SERVICE_B_URL}/api/b-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // ステータスコードが200であることを確認
      expect(resourceResponse.status).toBe(200);
      
      // レスポンス内容を確認。トークンの sub (主体) が サービスAのIDになっているか
      const resourceData = await resourceResponse.json() as any;
      expect(resourceData.client).toBe(process.env.CLIENT_ID_A);
    });
  });

  /**
   * シナリオ: サービスBからサービスAへの呼び出し
   * 目的: サービスB自身が発行したトークン（サービスA宛）を使って、
   *       サービスAのリソースにアクセスできることを確認する。
   */
  describe('認証フロー: サービスB -> サービスA', () => {
    it('サービスBが自身で発行したトークンで、サービスAのリソースにアクセスできること', async () => {
      
      // サービスBが自身でJWTを署名・発行する処理をシミュレート
      // (通常、サービスB内部で行われる処理と同じ)
      const token = await new SignJWT({ sub: process.env.CLIENT_ID_B })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setIssuer('service-b')         // 発行者はサービスB
        .setAudience('service-a')       // 宛先（Audience）はサービスA
        .setExpirationTime('1m')        // 有効期限 1分
        .sign(SECRET);

      // サービスAのAPIを叩く
      const response = await fetch(`${SERVICE_A_URL}/api/a-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // 成功を確認
      expect(response.status).toBe(200);
      const data = await response.json() as any;
      expect(data.client).toBe(process.env.CLIENT_ID_B);
    });
  });

  /**
   * 異常系テスト (セキュリティ・バリデーション)
   * 目的: 不正なトークンが正しく拒否されることを確認する。
   */
  describe('セキュリティとバリデーション: 異常系シナリオ', () => {
    
    it('宛先 (Audience) が異なるトークンの場合、サービスAへのアクセスを拒否すること', async () => {
      // サービスB向けのトークンを作成（サービスAには使えないはず）
      const token = await new SignJWT({ sub: process.env.CLIENT_ID_A })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('service-b')
        .setAudience('service-b') // 本来はA宛であるべき
        .sign(SECRET);

      const response = await fetch(`${SERVICE_A_URL}/api/a-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // 401 Unauthorized エラーが返ってくることを期待
      expect(response.status).toBe(401);
      
      const errorData = await response.json() as any;
      // エラー詳細に 'aud' (audience) に関するメッセージが含まれているか
      expect(errorData.details).toContain('aud');
    });

    it('不正なシークレットで署名されたトークンの場合、アクセスを拒否すること', async () => {
      const WRONG_SECRET = Buffer.from('wrong_secret_key_at_least_32_chars');
      
      const token = await new SignJWT({ sub: process.env.CLIENT_ID_B })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('service-b')
        .setAudience('service-a')
        .sign(WRONG_SECRET); // 間違った鍵で署名

      const response = await fetch(`${SERVICE_A_URL}/api/a-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      expect(response.status).toBe(401);
      const errorData = await response.json() as any;
      // シグネチャ（署名）エラーであることを確認
      expect(errorData.details).toContain('signature');
    });

    it('有効期限が切れたトークンの場合、アクセスを拒否すること', async () => {
      const token = await new SignJWT({ sub: process.env.CLIENT_ID_B })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)     // 1時間前
        .setExpirationTime(Math.floor(Date.now() / 1000) - 1800) // 30分前に期限切れ
        .setIssuer('service-b')
        .setAudience('service-a')
        .sign(SECRET);

      const response = await fetch(`${SERVICE_A_URL}/api/a-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      expect(response.status).toBe(401);
      const errorData = await response.json() as any;
      // 'exp' (expiration) エラーであることを確認
      expect(errorData.details).toContain('exp');
    });
    
    it('発行者 (Issuer) が不明な場合、アクセスを拒否すること', async () => {
      const token = await new SignJWT({ sub: process.env.CLIENT_ID_A })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('unknown-issuer') // 信頼されていない発行者
        .setAudience('service-a')
        .sign(SECRET);

      const response = await fetch(`${SERVICE_A_URL}/api/a-resource`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      expect(response.status).toBe(401);
      const errorData = await response.json() as any;
      // 'iss' (issuer) エラーであることを確認
      expect(errorData.details).toContain('iss');
    });
  });
});