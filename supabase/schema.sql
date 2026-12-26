create table tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null default substr(md5(gen_random_uuid()::text), 1, 8)
);
create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  tenant_id uuid not null references tenants,
  role text not null check (role in ('owner','member'))
);
create table files (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants,
  name text not null,
  unique (tenant_id, name)
);
create table versions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files on delete cascade,
  version_no int not null,
  path text unique not null,
  size bigint not null,
  created_at timestamptz not null default now()
);
create table shares (
  token text primary key,
  version_id uuid not null references versions on delete cascade,
  expires_at timestamptz not null
);
create table activity (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references tenants,
  user_email text not null,
  action text not null,
  file_name text not null,
  created_at timestamptz not null default now()
);

-- Adds a version in ONE transaction: checks quota, then removes old versions.
create function add_version(p_tenant uuid, p_name text, p_path text, p_size bigint, p_quota bigint, p_keep int)
returns jsonb language plpgsql as $$
declare fid uuid; used bigint; freed bigint := 0; removed jsonb;
begin
  -- lock the tenant so two uploads cannot both pass the quota check
  perform 1 from tenants where id = p_tenant for update;
  select id into fid from files where tenant_id = p_tenant and name = p_name;
  select coalesce(sum(v.size), 0) into used from versions v join files f on f.id = v.file_id where f.tenant_id = p_tenant;
  select coalesce(sum(size), 0) into freed from
    (select size from versions where file_id = fid order by version_no desc offset p_keep - 1) old;
  if used - freed + p_size > p_quota then
    return jsonb_build_object('ok', false, 'used', used);
  end if;
  if fid is null then
    insert into files (tenant_id, name) values (p_tenant, p_name) returning id into fid;
  end if;
  insert into versions (file_id, version_no, path, size)
    select fid, coalesce(max(version_no), 0) + 1, p_path, p_size from versions where file_id = fid;
  with gone as (
    delete from versions where id in
      (select id from versions where file_id = fid order by version_no desc offset p_keep)
    returning path
  ) select coalesce(jsonb_agg(path), '[]'::jsonb) into removed from gone;
  return jsonb_build_object('ok', true, 'removed', removed);
end $$;

-- Only our server (secret key) may touch the data
alter table tenants enable row level security;
alter table users enable row level security;
alter table files enable row level security;
alter table versions enable row level security;
alter table shares enable row level security;
alter table activity enable row level security;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
revoke execute on function add_version from public, anon, authenticated;
grant execute on function add_version to service_role;

-- Private storage bucket
insert into storage.buckets (id, name, public) values ('vault', 'vault', false);
