import { currentUser, db, fail, log, ownFile, storage } from "@/lib/server";

type Context = { params: Promise<{ id: string }> };

// PATCH {versionId}: restore an old version by making it the newest
export async function PATCH(request: Request, { params }: Context) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const file = await ownFile(user, (await params).id);
  const { versionId } = await request.json().catch(() => ({}));
  const version = file?.versions.find((v) => v.id === versionId);
  if (!file || !version) return fail(404, "Not found");
  await db().from("versions").update({ version_no: file.versions[0].version_no + 1 }).eq("id", version.id);
  await log(user.tenant_id, user.email, "restore", file.name);
  return Response.json({ ok: true });
}

export async function DELETE(_: Request, { params }: Context) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const file = await ownFile(user, (await params).id);
  if (!file) return fail(404, "Not found");
  if (user.role !== "owner") return fail(403, "Only the owner can delete files");
  const { error } = await db().from("files").delete().eq("id", file.id);
  if (error) return fail(503, "Delete failed");
  await storage().remove(file.versions.map((v) => v.path));
  await log(user.tenant_id, user.email, "delete", file.name);
  return Response.json({ ok: true });
}
