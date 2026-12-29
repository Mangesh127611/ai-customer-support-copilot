-- Prevent authenticated tenant members from reassigning records to another
-- member or tenant after creation. Tenant ownership is immutable at row level.
-- Apply after 202612280001_initial_multitenant_schema.sql.

create or replace function public.prevent_conversation_ownership_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
     or new.created_by is distinct from old.created_by then
    raise exception 'Conversation tenant and creator ownership are immutable'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_kb_document_ownership_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
     or new.uploaded_by is distinct from old.uploaded_by then
    raise exception 'Knowledge document tenant and uploader ownership are immutable'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists conversations_ownership_immutable
  on public.conversations;
create trigger conversations_ownership_immutable
before update on public.conversations
for each row
execute function public.prevent_conversation_ownership_change();

drop trigger if exists kb_documents_ownership_immutable
  on public.kb_documents;
create trigger kb_documents_ownership_immutable
before update on public.kb_documents
for each row
execute function public.prevent_kb_document_ownership_change();
