-- Tenant-scoped text knowledge base support.
-- Documents are stored as text chunks in Postgres for this first ingestion slice.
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
