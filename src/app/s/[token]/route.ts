import { db, fail, log, storage } from "@/lib/server";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { data: share } = await db().from("shares").select("expires_at,version_id")
    .eq("token", (await params).token).maybeSingle();
  if (!share) return fail(404, "This share link does not exist or the file was removed");
  const secondsLeft = Math.floor((Date.parse(share.expires_at) - Date.now()) / 1000);
  if (secondsLeft <= 0) return fail(410, "This share link has expired");
  const { data: version } = await db().from("versions").select("path,file_id").eq("id", share.version_id).single();
  const { data: file } = await db().from("files").select("name,tenant_id").eq("id", version!.file_id).single();
  // The storage URL must not outlive the share link
  const { data, error } = await storage().createSignedUrl(version!.path, Math.min(60, secondsLeft), { download: file!.name });
  if (error) return fail(502, "Storage is unavailable");
  await log(file!.tenant_id, "share link", "download", file!.name);
  return Response.redirect(data.signedUrl, 302);
}
