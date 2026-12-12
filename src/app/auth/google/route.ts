import { NextResponse, type NextRequest } from "next/server";
import { APP_URL, googleConfigured } from "@/lib/config";
import { safeNextPath } from "@/lib/login-link";
import { OAUTH_COOKIE, OAUTH_COOKIE_SECONDS, startGoogleSignIn } from "@/lib/google";

export async function GET(req: NextRequest) {
  if (!googleConfigured()) return NextResponse.redirect(`${APP_URL}/login`);
  const next = safeNextPath(req.nextUrl.searchParams.get("next") ?? "", "");
  const { url, cookie } = startGoogleSignIn(next);
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, cookie, {
    httpOnly: true,
    sameSite: "lax", // must survive the redirect back from Google
    secure: APP_URL.startsWith("https://"),
    path: "/auth/google",
    maxAge: OAUTH_COOKIE_SECONDS,
  });
  return res;
}
