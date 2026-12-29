-- Tenant-scoped text knowledge base support.
-- Text chunks are indexed in Postgres; original TXT uploads live in private Storage.
create index if not exists kb_chunks_content_fts_idx
  on public.kb_chunks using gin (to_tsvector('english', content));

create index if not exists kb_chunks_org_created_idx
  on public.kb_chunks (organization_id, created_at desc);

comment on column public.kb_documents.storage_path is
  'Internal source locator. Inline text sources use inline://<document UUID>; file storage is added separately.';

-- Only workspace owners and admins can remove a knowledge document.
-- Chunk rows are removed by the document foreign-key cascade.
create policy "workspace admins can delete knowledge documents"
on public.kb_documents for delete to authenticated
using (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.organization_id = (select public.current_organization_id())
      and p.role in ('owner', 'admin')
  )
);

-- Private text-file bucket. Paths are organization_id/user_id/file-name.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-knowledge', 'workspace-knowledge', false, 102400, array['text/plain'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "workspace members can read their knowledge files"
on storage.objects for select to authenticated
using (
  bucket_id = 'workspace-knowledge'
  and (storage.foldername(name))[1] = (select public.current_organization_id())::text
);

create policy "workspace members can upload their knowledge files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'workspace-knowledge'
  and (storage.foldername(name))[1] = (select public.current_organization_id())::text
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy "workspace admins can delete knowledge files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'workspace-knowledge'
  and (storage.foldername(name))[1] = (select public.current_organization_id())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.organization_id = (select public.current_organization_id())
      and p.role in ('owner', 'admin')
  )
);

-- One feedback record per user per assistant message.
create unique index if not exists analytics_response_feedback_once_idx
  on public.analytics_events ((metadata ->> 'message_id'), (metadata ->> 'user_id'))
  where event_type = 'response_feedback'
    and metadata ? 'message_id'
    and metadata ? 'user_id';
