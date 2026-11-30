import { randomUUID } from "node:crypto";
import { getAdmin } from "@/lib/server/admin";
import { requireAdmin } from "@/lib/server/content";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024;
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** The real format of the file, whatever the request claims. */
function formatOf(bytes: Uint8Array) {
  const at = (offset: number, text: string) =>
    [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  if (at(0, "RIFF") && at(8, "WEBP")) return { ext: "webp", type: "image/webp" };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { ext: "jpg", type: "image/jpeg" };
  if (bytes[0] === 0x89 && at(1, "PNG")) return { ext: "png", type: "image/png" };
  return null;
}

/** Stores a picture chosen in /admin and returns its public address. */
export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  const folder = new URL(request.url).searchParams.get("dossier");
  if (folder !== "opportunites" && folder !== "clubs") return reply({ error: "bad_request" }, 400);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES)
    return reply({ error: "too_large" }, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return reply({ error: "too_large" }, 413);
  const format = formatOf(bytes);
  if (!format) return reply({ error: "bad_image" }, 415);
  const path = `${folder}/${randomUUID()}.${format.ext}`;
  const { error } = await getAdmin()
    .storage.from("content")
    .upload(path, bytes, { contentType: format.type, cacheControl: "31536000" });
  if (error) {
    console.error(`admin upload: ${error.message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  return reply({
    url: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/content/${path}`,
  });
}
