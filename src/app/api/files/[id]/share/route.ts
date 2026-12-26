import { randomBytes } from "node:crypto";
import { CONFIG } from "@/config";
import { currentUser, db, fail, log, ownFile } from "@/lib/server";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const file = await ownFile(user, (await params).id);
  if (!file?.versions.length) return fail(404, "Not found");
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + CONFIG.shareMinutes * 60_000).toISOString();
  const { error } = await db().from("shares").insert({ token, version_id: file.versions[0].id, expires_at: expiresAt });
  if (error) return fail(503, "Could not create the link");
  await log(user.tenant_id, user.email, "share", file.name);
  return Response.json({ url: new URL(`/s/${token}`, request.url).href, expiresAt }, { status: 201 });
}
