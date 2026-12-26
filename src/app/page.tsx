"use client";
import { useCallback, useEffect, useState } from "react";

type Version = { id: string; version_no: number; size: number };
type FileRow = { id: string; name: string; versions: Version[] };
type Me = {
  email: string; role: string; tenant: string; tenant_id: string; inviteCode: string | null;
  activity: { id: number; user_email: string; action: string; file_name: string; created_at: string }[];
};
const mb = (n: number) => (n / 1024 / 1024).toFixed(2) + " MB";

async function api(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, { method, body: body ? JSON.stringify(body) : undefined, headers: body ? { "Content-Type": "application/json" } : {} });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Server error: check your settings and database");
  return data;
}

export default function Home() {
  const [me, setMe] = useState<Me | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [used, setUsed] = useState({ used: 0, quota: 1, remaining: 0 });
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ mode: "create", email: "", password: "", tenantName: "", inviteCode: "" });

  const load = useCallback(async () => {
    const user: Me = await api("/api/auth");
    setFiles(await api("/api/files"));
    setUsed(await api(`/api/tenants/${user.tenant_id}/usage`));
    setMe(user);
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);

  // Runs an action, shows any error, then refreshes
  async function run(action: () => Promise<unknown>) {
    setMessage("Working…");
    try {
      await action();
      setMessage((m) => (m === "Working…" ? "" : m));
      await load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function upload(file: File) {
    const ticket = await api("/api/files", "POST", { name: file.name, size: file.size });
    const sent = await fetch(ticket.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": ticket.type } });
    if (!sent.ok) throw new Error("Upload to storage failed");
    await api("/api/files/complete", "POST", { name: file.name, path: ticket.path });
  }

  if (!me) {
    const fields = [["email", "Email"], ["password", "Password (8+ characters)"],
      ...(form.mode === "create" ? [["tenantName", "Club or department name"]] : []),
      ...(form.mode === "join" ? [["inviteCode", "Invite code"]] : [])];
    return (
      <main className="card mx-auto mt-10 max-w-sm space-y-3">
        <h1>CampusDrive</h1>
        <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
          <option value="create">Create a new club</option>
          <option value="join">Join with invite code</option>
          <option value="login">Sign in</option>
        </select>
        {fields.map(([key, label]) => (
          <input key={key} placeholder={label} type={key === "password" ? "password" : "text"}
            value={form[key as keyof typeof form]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        ))}
        <button onClick={() => run(() => api("/api/auth", "POST", form))}>Continue</button>
        <p role="alert">{message}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="card flex justify-between">
        <div>
          <h1>{me.tenant}</h1>
          <p>{me.email} ({me.role}){me.inviteCode && ` · Invite code: ${me.inviteCode}`}</p>
        </div>
        <button onClick={async () => { await api("/api/auth", "DELETE"); location.reload(); }}>Sign out</button>
      </div>
      <div className="card">
        <p>Used {mb(used.used)} of {mb(used.quota)} · {mb(used.remaining)} free</p>
        <progress className="w-full" value={used.used} max={used.quota} />
        <input type="file" accept=".pdf,.png,.jpg,.docx" onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) run(() => upload(file));
        }} />
      </div>
      <p role="alert" className="break-all text-red-700">{message}</p>
      {files.map((f) => (
        <div key={f.id} className="card space-y-2">
          <h2>{f.name}</h2>
          <div className="flex flex-wrap gap-3">
            <a href={`/api/files/${f.id}/download`}>Download</a>
            {!f.name.toLowerCase().endsWith(".docx") && <a href={`/api/files/${f.id}/download?preview=1`} target="_blank">Preview</a>}
            <button onClick={() => run(async () => {
              const link = await api(`/api/files/${f.id}/share`, "POST");
              setMessage(`Share link (expires ${new Date(link.expiresAt).toLocaleTimeString()}): ${link.url}`);
            })}>Share</button>
            {me.role === "owner" && <button onClick={() => confirm("Delete all versions?") && run(() => api(`/api/files/${f.id}`, "DELETE"))}>Delete</button>}
          </div>
          {f.versions.map((v, i) => (
            <p key={v.id}>
              v{v.version_no} · {mb(v.size)} {i === 0 ? "(current)" : (
                <>
                  <a href={`/api/files/${f.id}/download?version=${v.id}`}>Download</a>{" "}
                  <button onClick={() => run(() => api(`/api/files/${f.id}`, "PATCH", { versionId: v.id }))}>Restore</button>
                </>
              )}
            </p>
          ))}
        </div>
      ))}
      <div className="card">
        <h2>Activity</h2>
        {me.activity.map((a) => <p key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.user_email} · {a.action} · {a.file_name}</p>)}
      </div>
    </main>
  );
}
