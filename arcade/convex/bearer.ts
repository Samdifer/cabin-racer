const HMAC = { name: "HMAC", hash: "SHA-256" };

/** Compares through SubtleCrypto.verify, which takes the same time wherever the two differ. */
export async function bearerMatches(header: string | null, secret: string) {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey("raw", bytes(secret), HMAC, false, ["sign", "verify"]);
  const expected = await crypto.subtle.sign("HMAC", key, bytes(secret));
  return crypto.subtle.verify("HMAC", key, expected, bytes(header.slice("Bearer ".length)));
}
