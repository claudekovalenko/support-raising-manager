import { PublicShell } from "@/components/PublicShell";
import { SubmitButton } from "@/components/SubmitButton";
import { sendLoginLink } from "@/lib/auth";
import { googleConfigured } from "@/lib/config";
import { redirect } from "next/navigation";
import { z } from "zod";

export const metadata = { title: "Sign in" };

async function requestLink(formData: FormData) {
  "use server";
  const email = z.string().email().safeParse(formData.get("email"));
  const next = String(formData.get("next") || "/account");
  if (!email.success) redirect(`/login?error=email&next=${encodeURIComponent(next)}`);
  await sendLoginLink(email.data, next);
  redirect(`/login?sent=1&next=${encodeURIComponent(next)}`);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = sp.next || "/account";
  return (
    <PublicShell>
      <div className="container-page flex justify-center py-16">
        <div className="card w-full max-w-md">
          {sp.sent ? (
            <div className="text-center">
              <div className="mb-4 text-4xl">✉️</div>
              <h1 className="h-section mb-3">Check your email</h1>
              <p className="text-muted">
                We sent you a sign-in link. Tap it on this device to continue. It expires in 30 minutes.
              </p>
              <a href={`/login?next=${encodeURIComponent(next)}`} className="btn-ghost mt-6">Use a different email</a>
            </div>
          ) : (
            <>
              <h1 className="h-section mb-2">Sign in</h1>
              <p className="mb-6 text-muted">No password needed. Continue with Google, or we&apos;ll email you a secure link.</p>
              {sp.error === "google" && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">Google sign-in didn&apos;t go through. Please try again, or use the email link.</p>}
              {googleConfigured() && (
                <>
                  <a href={`/auth/google?next=${encodeURIComponent(next)}`} className="btn-secondary flex w-full items-center justify-center gap-3">
                    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                    Continue with Google
                  </a>
                  <p className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></p>
                </>
              )}
              {sp.error === "email" && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">Please enter a valid email.</p>}
              {sp.error === "expired" && (
                <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">That link expired or was already used. Request a new one below.</p>
              )}
              <form action={requestLink} className="space-y-4">
                <input type="hidden" name="next" value={next} />
                <div>
                  <label className="label" htmlFor="email">Email</label>
                  <input id="email" name="email" type="email" required autoComplete="email" className="input" placeholder="you@example.com" />
                </div>
                <SubmitButton className="btn-primary w-full" pendingText="Sending…">Email me a sign-in link</SubmitButton>
              </form>
            </>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
