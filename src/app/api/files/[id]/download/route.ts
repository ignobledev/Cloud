import { currentUser, fail, log, ownFile, storage } from "@/lib/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const file = await ownFile(user, (await params).id);
  const query = new URL(request.url).searchParams;
  const version = query.has("version") ? file?.versions.find((v) => v.id === query.get("version")) : file?.versions[0];
  if (!file || !version) return fail(404, "Not found");
  // ?preview=1 opens in the browser instead of downloading
  const { data, error } = await storage().createSignedUrl(version.path, 60, query.has("preview") ? {} : { download: file.name });
  if (error) return fail(502, "Storage is unavailable");
  await log(user.tenant_id, user.email, "download", file.name);
  return Response.redirect(data.signedUrl, 302);
}
