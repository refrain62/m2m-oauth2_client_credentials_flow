import Fastify from 'fastify';
import { jwtVerify } from 'jose';
import * as dotenv from 'dotenv';
import path from 'path';

// ルートの .env を読み込む
dotenv.config({ path: path.join(__dirname, '../.env') });

import { dummyAResource } from './mock-data';

const fastify = Fastify({ logger: true });
const SECRET = Buffer.from(process.env.SHARED_SECRET || 'default_secret_32_chars_minimum_length');
const PORT = 3001;

// 1. 自身のAPI (サービスBが発行したトークンを検証する)
fastify.get('/api/a-resource', async (request, reply) => {
  const authHeader = request.headers.authorization;
  const token = authHeader?.split(' ')[1];

  // クエリパラメータやヘッダーでモックモードを切り替える例
  const isMock = request.headers['x-mock-response'] === 'true';
  if (isMock) {
    return dummyAResource;
  }

  if (!token) return reply.status(401).send({ error: 'Missing token' });

  try {
    // サービスB (Issuer) が発行した自分宛 (Audience) のトークンを検証
    const { payload } = await jwtVerify(token, SECRET, {
      issuer: 'service-b',
      audience: 'service-a',
    });

    return { 
      ...dummyAResource,
      client: payload.sub as string,
    };
  } catch (err: any) {
    return reply.status(401).send({ error: 'Invalid token', details: err.message });
  }
});

// 2. サービスBを呼び出すクライアント機能 (双方向デモ用)
fastify.get('/api/call-b', async (request, reply) => {
  try {
    // 1. サービスBからトークンを取得
    const tokenResponse = await fetch('http://localhost:3000/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.CLIENT_ID_A,
        client_secret: process.env.CLIENT_SECRET_A,
        grant_type: 'client_credentials'
      })
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      throw new Error(`Token request failed: ${JSON.stringify(errorData)}`);
    }

    const tokenData = await tokenResponse.json() as any;
    const token = tokenData.access_token;

    // 2. 取得したトークンでサービスBのリソースを叩く
    const response = await fetch('http://localhost:3000/api/b-resource', {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`API call failed: ${JSON.stringify(errorData)}`);
    }

    const data = await response.json();

    return { 
      message: 'Service A successfully called Service B!',
      serviceBResponse: data 
    };
  } catch (err: any) {
    return reply.status(500).send({ 
      error: 'Failed to call Service B', 
      details: err.message 
    });
  }
});

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`Service A (Client/Resource) listening on port ${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
