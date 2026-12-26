import { checkUpload, currentUser, fail, record, storage, usage } from "@/lib/server";

// Called after the browser has uploaded straight to storage
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "Please sign in");
  const { name, path } = await request.json().catch(() => ({}));
  const [folder, object, extra] = String(path).split("/");
  if (folder !== user.tenant_id || !object || extra || !String(path).endsWith("." + String(name).split(".").pop()!.toLowerCase()))
    return fail(403, "Invalid upload");
  // Use the size storage reports, not what the browser claims
  const { data } = await storage().list(folder, { search: object });
  const size = data?.[0]?.metadata?.size;
  if (!size) return fail(404, "Upload not found");
  const rejected = checkUpload(String(name), size, (await usage(user.tenant_id)).used);
  if (rejected) {
    await storage().remove([path]);
    return rejected;
  }
  return record(user, name, path, size);
}
