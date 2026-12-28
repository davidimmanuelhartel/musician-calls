// PKCE cookies belong to the host where the musician started signing in.
// Never build redirect links from arbitrary request headers.
const productionOrigins = ['https://musician-calls.vercel.app', 'https://tutti.davidhartel.com'];

export function authOrigin(origin: string | null, configured: string) {
  const fallback = new URL(configured).origin;
  return origin && productionOrigins.includes(fallback) && productionOrigins.includes(origin)
    ? origin
    : fallback;
}
