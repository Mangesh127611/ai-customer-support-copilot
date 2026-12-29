-- Allow workspace owners/admins to backfill missing chunk embeddings without
-- granting agents or other tenants write access to knowledge content.
create policy "workspace admins can update knowledge chunk embeddings"
on public.kb_chunks for update to authenticated
using (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.organization_id = (select public.current_organization_id())
      and p.role in ('owner', 'admin')
  )
)
with check (
  organization_id = (select public.current_organization_id())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.organization_id = (select public.current_organization_id())
      and p.role in ('owner', 'admin')
  )
);

create or replace function public.prevent_knowledge_chunk_content_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.id is distinct from new.id
    or old.organization_id is distinct from new.organization_id
    or old.document_id is distinct from new.document_id
    or old.content is distinct from new.content
    or old.metadata is distinct from new.metadata
    or old.created_at is distinct from new.created_at then
    raise exception 'Knowledge chunk content and ownership are immutable'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger knowledge_chunk_content_immutable
before update on public.kb_chunks
for each row execute function public.prevent_knowledge_chunk_content_change();
