/**
 * The API layer needs the current access token synchronously on every request.
 * AuthProvider keeps this in sync with the Supabase session; the /output route
 * leaves it empty so it keeps using the public output endpoints.
 */
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}
