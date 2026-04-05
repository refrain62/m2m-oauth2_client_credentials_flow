import { paths } from './types/openapi';

type AResourceResponse = paths['/api/a-resource']['get']['responses']['200']['content']['application/json'];

export const dummyAResource: AResourceResponse = {
  data: "Success! A-resource accessed (Mock Data).",
  client: "service-b-client",
  message: "Hello from Service A (Mock Data)"
};
