import { cookies } from "next/headers";
import { checkPassword, currentUser, db, fail, hashPassword, log, startSession } from "@/lib/server";

// GET: who am I?  POST: login, create a tenant, or join one.  DELETE: logout.
export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const { data: tenant } = await db().from("tenants").select("name,invite_code").eq("id", user.tenant_id).single();
  const { data: activity } = await db().from("activity").select("*").eq("tenant_id", user.tenant_id)
    .order("id", { ascending: false }).limit(50);
  return Response.json({
    ...user, tenant: tenant!.name, activity,
    inviteCode: user.role === "owner" ? tenant!.invite_code : null,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!email.includes("@") || password.length < 8) return fail(400, "Enter an email and a password of 8+ characters");
  const { data: existing } = await db().from("users").select("*").eq("email", email).maybeSingle();

  if (body.mode === "login") {
    if (!existing || !checkPassword(password, existing.password_hash)) return fail(401, "Wrong email or password");
    await startSession(existing.id);
    return Response.json({ ok: true });
  }
  if (existing) return fail(409, "This email is already registered");

  let tenantId: string;
  if (body.mode === "join") {
    const { data } = await db().from("tenants").select("id").eq("invite_code", String(body.inviteCode).trim()).maybeSingle();
    if (!data) return fail(404, "Invalid invite code");
    tenantId = data.id;
  } else {
    const name = String(body.tenantName ?? "").trim();
    if (!name) return fail(400, "Enter a club or department name");
    const { data, error } = await db().from("tenants").insert({ name }).select("id").single();
    if (error) return fail(503, "Database unavailable");
    tenantId = data.id;
  }
  const role = body.mode === "join" ? "member" : "owner";
  const { data: user, error } = await db().from("users")
    .insert({ email, password_hash: hashPassword(password), tenant_id: tenantId, role }).select("id").single();
  if (error) return fail(409, "Could not create the account");
  await log(tenantId, email, role === "owner" ? "created tenant" : "joined", "-");
  await startSession(user.id);
  return Response.json({ ok: true }, { status: 201 });
}

export async function DELETE() {
  (await cookies()).delete("session");
  return Response.json({ ok: true });
}
