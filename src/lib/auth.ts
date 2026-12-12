import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { adminEmails, APP_URL } from "./config";
import { createLoginUrl } from "./login-link";
import { escapeHtml } from "./markdown";
import { sendEmail } from "./messaging";

const SESSION_COOKIE = "srm_session";
const SESSION_DAYS = 90;
const LOGIN_TOKEN_MINUTES = 30;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Creates the user if needed and emails them a one-click sign-in link. */
export async function sendLoginLink(rawEmail: string, next = "/account") {
  const email = normalizeEmail(rawEmail);

  // Basic throttle: at most 5 links per email per 15 minutes.
  const recent = await db.loginToken.count({
    where: { email, kind: "LOGIN", createdAt: { gt: new Date(Date.now() - 15 * 60 * 1000) } },
  });
  if (recent >= 5) return;

  const url = await createLoginUrl(email, next, LOGIN_TOKEN_MINUTES);
  await sendEmail({
    to: email,
    subject: "Your sign-in link",
    text: `Click to sign in:\n\n${url}\n\nThis link expires in ${LOGIN_TOKEN_MINUTES} minutes. If you didn't request it, you can ignore this email.`,
    html: `<p>Click the button below to sign in.</p><p><a href="${url}" style="display:inline-block;background:#1f4d3a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Sign in</a></p><p style="color:#666;font-size:13px">This link expires in ${LOGIN_TOKEN_MINUTES} minutes. If you didn't request it, you can ignore this email.</p>`,
  });
}

/** Tells a newly approved partner they're in, with a link that signs them in to the updates. */
export async function sendApprovalEmail(email: string, name: string) {
  const url = await createLoginUrl(email, "/updates", 7 * 24 * 60, "UPDATE");
  const hi = name ? `Hi ${name.split(" ")[0]},` : "Hi friend,";
  await sendEmail({
    to: email,
    subject: "You're in: partner updates are open to you",
    text: `${hi}\n\nThank you for partnering with me. You can now read the partner updates:\n\n${url}\n\nThis link signs you in and works once within 7 days. After that, sign in at ${APP_URL}/login.`,
    html: `<p>${escapeHtml(hi)}</p><p>Thank you for partnering with me. You can now read the partner updates.</p><p><a href="${url}" style="display:inline-block;background:#1f4d3a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Read the updates</a></p><p style="color:#666;font-size:13px">This link signs you in and works once within 7 days. After that, sign in at ${escapeHtml(APP_URL)}/login.</p>`,
  });
}

/** Consumes a login token and starts a session. Returns the user or null. */
export async function verifyLoginToken(token: string) {
  const record = await db.loginToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) return null;

  await db.loginToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  return signInVerifiedEmail(record.email);
}

/**
 * Starts a session for an email address that has been proven to belong to this person
 * (by a one-time emailed link, or by Google). Creates the account on first sign-in.
 */
export async function signInVerifiedEmail(rawEmail: string, name = "") {
  const email = normalizeEmail(rawEmail);
  const record = { email };
  const isAdmin = adminEmails().includes(record.email);
  const isNew = !(await db.user.findUnique({ where: { email: record.email }, select: { id: true } }));
  const user = await db.user.upsert({
    where: { email: record.email },
    create: { email: record.email, name: name.slice(0, 120), role: isAdmin ? "ADMIN" : "SUPPORTER" },
    update: isAdmin ? { role: "ADMIN" } : {},
  });

  if (isNew && !isAdmin) {
    // Their email is verified, but they aren't a partner yet. Let the admin decide.
    for (const admin of adminEmails()) {
      await sendEmail({
        to: admin,
        subject: `New sign-in: ${record.email} is waiting for approval`,
        text: `${record.email} signed in for the first time. They can't read partner updates until you approve them:\n\n${APP_URL}/admin/supporters/${user.id}`,
        html: `<p>${escapeHtml(record.email)} signed in for the first time. They can't read partner updates until you approve them.</p><p><a href="${APP_URL}/admin/supporters/${user.id}">Review in dashboard</a></p>`,
      });
    }
  }

  const sessionToken = randomToken();
  await db.session.create({
    data: {
      tokenHash: sha256(sessionToken),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: APP_URL.startsWith("https://"),
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return user;
}

export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
});

export async function requireUser(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Who may read partner-only updates and their photos: you, and partners you've approved. */
export function canReadPartnerUpdates(user: { role: string; approved: boolean } | null | undefined) {
  return Boolean(user && (user.role === "ADMIN" || user.approved));
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/account");
  return user;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}
