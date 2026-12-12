import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, verifyLoginToken } from "@/lib/auth";
import { APP_URL } from "@/lib/config";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const nextParam = req.nextUrl.searchParams.get("next") ?? "";
  const wanted = nextParam.startsWith("/") && !nextParam.startsWith("//") && nextParam !== "/account" ? nextParam : "";
  const user = token ? await verifyLoginToken(token) : null;
  if (!user) {
    // An old or already-used link from an update email: if they're signed in on this device, just open the page.
    if (wanted && (await getCurrentUser())) return NextResponse.redirect(`${APP_URL}${wanted}`);
    const back = wanted ? `&next=${encodeURIComponent(wanted)}` : "";
    return NextResponse.redirect(`${APP_URL}/login?error=expired${back}`);
  }
  const fallback = user.role === "ADMIN" ? "/admin" : "/account";
  return NextResponse.redirect(`${APP_URL}${wanted || fallback}`);
}
