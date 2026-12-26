import { randomUUID } from "node:crypto";
import { CONFIG } from "@/config";
import { checkUpload, currentUser, extension, fail, listFiles, record, storage, usage } from "@/lib/server";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  return Response.json(await listFiles(user.tenant_id));
}

// Two ways: form-data "file" (small files), or JSON {name,size} to get an upload URL
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const form = request.headers.get("content-type")?.includes("multipart");
  const body = form ? (await request.formData()).get("file") : await request.json().catch(() => null);
  const name = String(body?.name ?? "");
  const size = Number(body?.size);
  if (!(size > 0)) return fail(400, "Choose a non-empty file");
  const rejected = checkUpload(name, size, (await usage(user.tenant_id)).used);
  if (rejected) return rejected;

  // The folder is the tenant id; the user never chooses the path
  const path = `${user.tenant_id}/${randomUUID()}.${extension(name)}`;
  if (form) {
    if (size > CONFIG.maxDirectPostBytes) return fail(413, "Over 4 MB: request an upload URL with JSON {name,size}");
    const { error } = await storage().upload(path, body as File, { contentType: CONFIG.types[extension(name)] });
    if (error) return fail(502, "Storage upload failed");
    return record(user, name, path, size);
  }
  const { data, error } = await storage().createSignedUploadUrl(path);
  if (error) return fail(502, "Storage is unavailable");
  return Response.json({ uploadUrl: data.signedUrl, path, type: CONFIG.types[extension(name)] });
}
