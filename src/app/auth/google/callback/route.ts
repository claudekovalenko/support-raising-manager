import { NextResponse, type NextRequest } from "next/server";
import { signInVerifiedEmail } from "@/lib/auth";
import { APP_URL, googleConfigured } from "@/lib/config";
import { finishGoogleSignIn, OAUTH_COOKIE, readFlowCookie, sameString } from "@/lib/google";

export async function GET(req: NextRequest) {
  const flow = readFlowCookie(req.cookies.get(OAUTH_COOKIE)?.value);
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code") ?? "";
  const back = flow?.next ? `&next=${encodeURIComponent(flow.next)}` : "";
  const fail = () => {
    const res = NextResponse.redirect(`${APP_URL}/login?error=google${back}`);
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/google" });
    return res;
  };

  // The state must match the one we set in this browser, so nobody can sign you in to their account.
  if (!googleConfigured() || !flow || !code || !sameString(state, flow.state)) return fail();
  const identity = await finishGoogleSignIn(code, flow).catch(() => null);
  if (!identity) return fail();

  const user = await signInVerifiedEmail(identity.email, identity.name);
  const fallback = user.role === "ADMIN" ? "/admin" : "/account";
  const res = NextResponse.redirect(`${APP_URL}${flow.next && flow.next !== "/account" ? flow.next : fallback}`);
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/google" });
  return res;
}
