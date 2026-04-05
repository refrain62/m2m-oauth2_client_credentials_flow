import Fastify from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import * as dotenv from 'dotenv';
import path from 'path';

// ルートの .env を読み込む
dotenv.config({ path: path.join(__dirname, '../.env') });

import { dummyBResource, dummyToken } from './mock-data';

const fastify = Fastify({ logger: true });
const SECRET = Buffer.from(process.env.SHARED_SECRET || 'default_secret_32_chars_minimum_length');
const PORT = 3000;

// 1. トークン発行エンドポイント (OAuth2 /token)
fastify.post('/token', async (request, reply) => {
  const { client_id, client_secret, grant_type } = request.body as any;

  // モックモードのチェック
  if (request.headers['x-mock-response'] === 'true') {
    return dummyToken;
  }

  // 簡易的なクライアント認証 (本来はDB照合)
  const isValidA = client_id === process.env.CLIENT_ID_A && client_secret === process.env.CLIENT_SECRET_A;
  const isValidB = client_id === process.env.CLIENT_ID_B && client_secret === process.env.CLIENT_SECRET_B;

  if (!isValidA && !isValidB) {
    return reply.status(401).send({ error: 'invalid_client' });
  }

  // Audience (aud) をリクエストから取得するか、デフォルトを設定
  const audience = client_id === process.env.CLIENT_ID_A ? 'service-b' : 'service-a';

  const token = await new SignJWT({ sub: client_id })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('service-b')
    .setAudience(audience)
    .setExpirationTime('1h')
    .sign(SECRET);

  return { access_token: token, token_type: 'Bearer', expires_in: 3600 };
});

// 2. 自身のAPI (トークン検証あり)
fastify.get('/api/b-resource', async (request, reply) => {
  const authHeader = request.headers.authorization;
  const token = authHeader?.split(' ')[1];

  // モックモードのチェック
  if (request.headers['x-mock-response'] === 'true') {
    return dummyBResource;
  }

  if (!token) return reply.status(401).send({ error: 'Missing token' });

  try {
    const { payload } = await jwtVerify(token, SECRET, {
      issuer: 'service-b',
      audience: 'service-b', // 自分宛のトークンかチェック
    });
    return { 
      ...dummyBResource,
      client: payload.sub as string,
    };
  } catch (err: any) {
    return reply.status(401).send({ error: 'Invalid token', details: err.message });
  }
});

// 3. サービスAを呼び出すクライアント機能 (双方向デモ用)
fastify.get('/api/call-a', async (request, reply) => {
  try {
    // 自身でトークンを生成 (Issuerは自分、AudienceはA)
    const token = await new SignJWT({ sub: process.env.CLIENT_ID_B })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setIssuer('service-b')
      .setAudience('service-a')
      .setExpirationTime('1m')
      .sign(SECRET);

    // サービスA (Port 3001) を呼び出す
    const response = await fetch('http://localhost:3001/api/a-resource', {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`API call failed: ${JSON.stringify(errorData)}`);
    }

    const data = await response.json();

    return { 
      message: 'Service B successfully called Service A!',
      serviceAResponse: data 
    };
  } catch (err: any) {
    return reply.status(500).send({ 
      error: 'Failed to call Service A', 
      details: err.message 
    });
  }
});

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`Service B (Issuer) listening on port ${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
