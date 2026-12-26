import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { CONFIG } from "@/config";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
export const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
export const storage = () => db().storage.from(CONFIG.bucket);
export const fail = (status: number, error: string) => Response.json({ error }, { status });

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function checkPassword(password: string, stored: string) {
  const again = hashPassword(password, stored.split(":")[0]);
  return timingSafeEqual(Buffer.from(again), Buffer.from(stored));
}

// The cookie is "userId.signature", so a user cannot change the id
const sign = (id: string) => createHmac("sha256", env("SESSION_SECRET")).update(id).digest("hex");

export async function startSession(userId: string) {
  (await cookies()).set("session", `${userId}.${sign(userId)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86400, path: "/",
  });
}

export type User = { id: string; email: string; tenant_id: string; role: string };

export async function currentUser(): Promise<User | null> {
  const [id, signature] = ((await cookies()).get("session")?.value ?? "").split(".");
  if (!id || signature !== sign(id)) return null;
  const { data } = await db().from("users").select("id,email,tenant_id,role").eq("id", id).maybeSingle();
  return data;
}

export async function log(tenantId: string, email: string, action: string, fileName: string) {
  await db().from("activity").insert({ tenant_id: tenantId, user_email: email, action, file_name: fileName });
}

/** TENANT ISOLATION: a file is found only inside the signed-in user's tenant. */
export async function ownFile(user: User, fileId: string) {
  const { data } = await db().from("files").select("id,name,versions(id,version_no,path,size,created_at)")
    .eq("id", fileId).eq("tenant_id", user.tenant_id).maybeSingle();
  data?.versions.sort((a, b) => b.version_no - a.version_no);
  return data;
}

export async function listFiles(tenantId: string) {
  const { data, error } = await db().from("files").select("id,name,versions(id,version_no,size,created_at)")
    .eq("tenant_id", tenantId).order("name");
  if (error) throw error;
  data.forEach((f) => f.versions.sort((a, b) => b.version_no - a.version_no));
  return data;
}

export async function usage(tenantId: string) {
  const used = (await listFiles(tenantId)).flatMap((f) => f.versions).reduce((sum, v) => sum + v.size, 0);
  return { used, quota: CONFIG.quotaBytes, remaining: CONFIG.quotaBytes - used };
}

export const extension = (name: string) => name.split(".").pop()!.toLowerCase();

export function checkUpload(name: string, size: number, used: number) {
  if (!name || name.length > 120 || !name.includes(".") || !CONFIG.types[extension(name)])
    return fail(415, "Only PDF, PNG, JPG and DOCX files are allowed");
  if (size > CONFIG.quotaBytes) return quotaError(size, used);
  return null;
}
export const quotaError = (size: number, used: number) =>
  fail(413, `Quota exceeded: file is ${size} bytes, used ${used} of ${CONFIG.quotaBytes}, only ${CONFIG.quotaBytes - used} bytes free`);

/** Records an object that is already in storage. Deletes it if the quota rejects it. */
export async function record(user: User, name: string, path: string, size: number) {
  const { data, error } = await db().rpc("add_version", {
    p_tenant: user.tenant_id, p_name: name, p_path: path, p_size: size,
    p_quota: CONFIG.quotaBytes, p_keep: CONFIG.versionsKept,
  });
  if (error) return fail(409, "Could not save the file");
  if (!data.ok) {
    await storage().remove([path]);
    return quotaError(size, data.used);
  }
  if (data.removed.length) await storage().remove(data.removed);
  await log(user.tenant_id, user.email, "upload", name);
  return Response.json({ ok: true }, { status: 201 });
}
