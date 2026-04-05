import { paths } from './types/openapi';

type BResourceResponse = paths['/api/b-resource']['get']['responses']['200']['content']['application/json'];
type TokenResponse = paths['/token']['post']['responses']['200']['content']['application/json'];

export const dummyBResource: BResourceResponse = {
  data: "Success! B-resource accessed (Mock Data).",
  client: "service-a-client",
  message: "Hello from Service B (Mock Data)"
};

export const dummyToken: TokenResponse = {
  access_token: "dummy-access-token-for-testing",
  token_type: "Bearer",
  expires_in: 3600
};
