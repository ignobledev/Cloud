import { currentUser, fail, usage } from "@/lib/server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  if ((await params).id !== user.tenant_id) return fail(404, "Not found");
  return Response.json(await usage(user.tenant_id));
}
