import { canReadPartnerUpdates, getCurrentUser } from "@/lib/auth";
import { readPhoto } from "@/lib/uploads";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const photo = await readPhoto(file);
  if (!photo) return new Response("Not found", { status: 404 });
  // Website photos are public. Photos in a partner-only or unpublished update need an approved partner.
  const restricted = photo.update && (photo.update.visibility !== "PUBLIC" || photo.update.status !== "PUBLISHED");
  if (restricted && !canReadPartnerUpdates(await getCurrentUser())) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": restricted ? "private, max-age=3600" : "public, max-age=31536000, immutable",
    },
  });
}
