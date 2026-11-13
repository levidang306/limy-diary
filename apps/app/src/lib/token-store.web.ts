// Web: the refresh token is an HttpOnly cookie set by the API — JavaScript never sees it, so an XSS
// bug cannot steal a long-lived credential. Nothing to store here.
export const tokenStore = {
  holdsRefreshToken: false,
  get: async (): Promise<string | null> => null,
  set: async (_token: string): Promise<void> => {},
  clear: async (): Promise<void> => {},
};
