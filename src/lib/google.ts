import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { APP_URL } from "./config";
import { randomToken } from "./crypto";

// Google sign-in (OpenID Connect, authorization code flow with PKCE). No extra libraries:
// the ID token comes straight from Google's token endpoint over TLS, so per the OpenID spec
// we check its claims (issuer, audience, expiry, nonce, verified email) rather than its signature.

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE = "srm_oauth";
export const OAUTH_COOKIE_SECONDS = 10 * 60;

export const redirectUri = () => `${APP_URL}/auth/google/callback`;

export type OAuthState = { state: string; verifier: string; nonce: string; next: string };

export function startGoogleSignIn(next: string) {
  const flow: OAuthState = { state: randomToken(), verifier: randomToken(48), nonce: randomToken(), next };
  const challenge = createHash("sha256").update(flow.verifier).digest("base64url");
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: Buffer.from(JSON.stringify(flow)).toString("base64url") };
}

export function readFlowCookie(value: string | undefined): OAuthState | null {
  if (!value) return null;
  try {
    const f = JSON.parse(Buffer.from(value, "base64url").toString());
    return typeof f.state === "string" && typeof f.verifier === "string" && typeof f.nonce === "string" && typeof f.next === "string" ? f : null;
  } catch {
    return null;
  }
}

export function sameString(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Swaps the authorization code for Google's ID token and returns the verified identity, or null. */
export async function finishGoogleSignIn(code: string, flow: OAuthState): Promise<{ email: string; name: string } | null> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }),
  });
  if (!res.ok) return null;
  const { id_token: idToken } = (await res.json()) as { id_token?: string };
  if (!idToken) return null;
  return checkIdToken(idToken, flow.nonce);
}

export function checkIdToken(idToken: string, nonce: string, now = Date.now()) {
  const part = idToken.split(".")[1];
  if (!part) return null;
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(part, "base64url").toString());
  } catch {
    return null;
  }
  const issOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  const audOk = claims.aud === process.env.GOOGLE_CLIENT_ID;
  const fresh = typeof claims.exp === "number" && claims.exp * 1000 > now;
  const nonceOk = typeof claims.nonce === "string" && sameString(claims.nonce, nonce);
  const verified = claims.email_verified === true && typeof claims.email === "string";
  if (!(issOk && audOk && fresh && nonceOk && verified)) return null;
  return { email: String(claims.email), name: typeof claims.name === "string" ? claims.name : "" };
}
