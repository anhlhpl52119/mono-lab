import { createApiSession } from './session';

export { SessionError } from './session';

export const { api, publicApi, session } = createApiSession(
  import.meta.env.VITE_API_BASE_URL || '/api',
  document.baseURI,
);
