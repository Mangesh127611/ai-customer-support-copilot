-- Multi-tenant foundation for AI Customer Support Copilot.
-- Apply in Supabase SQL Editor. All customer data is isolated by organization_id.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.member_role as enum ('owner', 'admin', 'agent');
create type public.conversation_status as enum ('open', 'resolved', 'escalated');
create type public.message_sender as enum ('customer', 'assistant', 'agent', 'system');
create type public.document_status as enum ('queued', 'processing', 'ready', 'failed');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null default '',
  role public.member_role not null default 'agent',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  customer_name text not null default '',
  customer_email text,
  status public.conversation_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender public.message_sender not null,
  content text not null check (char_length(content) between 1 and 20000),
  sources jsonb not null default '[]'::jsonb,
  confidence numeric(5,2) check (confidence is null or confidence between 0 and 100),
  created_at timestamptz not null default now()
);

create table public.kb_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 240),
  storage_path text not null,
  mime_type text not null,
  status public.document_status not null default 'queued',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, storage_path)
);

create table public.kb_chunks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.kb_documents(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 12000),
  embedding extensions.vector(1536),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  event_type text not null check (char_length(event_type) between 1 and 80),
  response_time_ms integer check (response_time_ms is null or response_time_ms >= 0),
  resolved_by_ai boolean,
  escalated boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index profiles_org_idx on public.profiles(organization_id);
create index conversations_org_created_idx on public.conversations(organization_id, created_at desc);
create index conversations_org_status_idx on public.conversations(organization_id, status);
create index messages_org_conversation_idx on public.messages(organization_id, conversation_id, created_at);
create index kb_documents_org_created_idx on public.kb_documents(organization_id, created_at desc);
create index kb_chunks_org_document_idx on public.kb_chunks(organization_id, document_id);
create index analytics_org_created_idx on public.analytics_events(organization_id, created_at desc);
create index kb_chunks_embedding_idx on public.kb_chunks
  using hnsw (embedding extensions.vector_cosine_ops) where embedding is not null;

-- Stable, tightly scoped helper: callers can only resolve their own tenant.
create or replace function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id
  from public.profiles p
  where p.id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.current_organization_id() from public;
grant execute on function public.current_organization_id() to authenticated;

-- New signups receive a private workspace and owner profile. Role and tenant
-- membership are never accepted from user-controlled signup metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_name text;
  org_id uuid;
  org_slug text;
begin
  org_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'organization_name'), ''),
    'My Workspace'
  );
  org_slug := 'workspace-' || replace(gen_random_uuid()::text, '-', '');

  insert into public.organizations (name, slug)
  values (left(org_name, 120), org_slug)
  returning id into org_id;

  insert into public.profiles (id, organization_id, full_name, role)
  values (
    new.id,
    org_id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    'owner'
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RLS is enabled on every tenant-owned table.
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.kb_documents enable row level security;
alter table public.kb_chunks enable row level security;
alter table public.analytics_events enable row level security;

create policy "members can read their organization"
on public.organizations for select to authenticated
using (id = (select public.current_organization_id()));

create policy "members can read profiles in their organization"
on public.profiles for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members can read conversations in their organization"
on public.conversations for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members can create conversations in their organization"
on public.conversations for insert to authenticated
with check (
  organization_id = (select public.current_organization_id())
  and (created_by is null or created_by = (select auth.uid()))
);

create policy "members can update conversations in their organization"
on public.conversations for update to authenticated
using (organization_id = (select public.current_organization_id()))
with check (organization_id = (select public.current_organization_id()));

create policy "members can read messages in their organization"
on public.messages for select to authenticated
using (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and c.organization_id = messages.organization_id
  )
);

create policy "members can add messages in their organization"
on public.messages for insert to authenticated
with check (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and c.organization_id = messages.organization_id
  )
);

create policy "members can read knowledge documents in their organization"
on public.kb_documents for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members can add knowledge documents in their organization"
on public.kb_documents for insert to authenticated
with check (
  organization_id = (select public.current_organization_id())
  and (uploaded_by is null or uploaded_by = (select auth.uid()))
);

create policy "members can update knowledge documents in their organization"
on public.kb_documents for update to authenticated
using (organization_id = (select public.current_organization_id()))
with check (organization_id = (select public.current_organization_id()));

create policy "members can read knowledge chunks in their organization"
on public.kb_chunks for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members can add knowledge chunks in their organization"
on public.kb_chunks for insert to authenticated
with check (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.kb_documents d
    where d.id = kb_chunks.document_id
      and d.organization_id = kb_chunks.organization_id
  )
);

create policy "members can read analytics in their organization"
on public.analytics_events for select to authenticated
using (organization_id = (select public.current_organization_id()));

create policy "members can add analytics in their organization"
on public.analytics_events for insert to authenticated
with check (organization_id = (select public.current_organization_id()));

-- Search always derives the tenant from the authenticated session; a caller
-- cannot supply another organization's ID.
create or replace function public.match_knowledge_chunks(
  query_embedding extensions.vector(1536),
  match_count integer default 5,
  min_similarity float default 0.2
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  metadata jsonb,
  similarity float
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    chunk.id,
    chunk.document_id,
    chunk.content,
    chunk.metadata,
    1 - (chunk.embedding OPERATOR(extensions.<=>) query_embedding) as similarity
  from public.kb_chunks chunk
  where chunk.organization_id = (select public.current_organization_id())
    and chunk.embedding is not null
    and (1 - (chunk.embedding OPERATOR(extensions.<=>) query_embedding)) >= min_similarity
  order by chunk.embedding OPERATOR(extensions.<=>) query_embedding
  limit least(greatest(match_count, 1), 20);
$$;

revoke all on function public.match_knowledge_chunks(extensions.vector, integer, float) from public;
grant execute on function public.match_knowledge_chunks(extensions.vector, integer, float) to authenticated;

-- No client-side role/tenant writes and no deletes are granted by these policies.
-- Add explicit owner/admin workflows only after server-side authorization tests.
