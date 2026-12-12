import "server-only";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { APP_URL } from "./config";

/** "LOGIN" links are requested on the sign-in page; "UPDATE" links ride along in update emails and texts. */
export type LoginLinkKind = "LOGIN" | "UPDATE";

export function safeNextPath(next: string, fallback = "/account") {
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/** Stores a one-time sign-in token and returns the link that redeems it, then goes to `next`. */
export async function createLoginUrl(email: string, next: string, minutes: number, kind: LoginLinkKind = "LOGIN") {
  const token = randomToken();
  await db.loginToken.create({
    data: { email, kind, tokenHash: sha256(token), expiresAt: new Date(Date.now() + minutes * 60 * 1000) },
  });
  return `${APP_URL}/auth/verify?token=${encodeURIComponent(token)}&next=${encodeURIComponent(safeNextPath(next))}`;
}
