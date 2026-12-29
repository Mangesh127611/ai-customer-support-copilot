-- Tenant-scoped semantic knowledge retrieval using OpenAI text-embedding-3-small (1536 dims).
-- Existing chunks remain valid; only newly ingested documents receive embeddings automatically.

create or replace function public.match_knowledge_chunks(
  query_embedding extensions.vector(1536),
  match_count integer default 5,
  filter_organization_id uuid default null
)
returns table (
  id uuid,
  content text,
  metadata jsonb,
  similarity double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.content,
    c.metadata,
    1 - (c.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.kb_chunks c
  where c.embedding is not null
    and c.organization_id = (select public.current_organization_id())
    and c.organization_id = filter_organization_id
  order by c.embedding operator(extensions.<=>) query_embedding
  limit greatest(1, least(coalesce(match_count, 5), 10));
$$;

revoke all on function public.match_knowledge_chunks(extensions.vector, integer, uuid) from public;
grant execute on function public.match_knowledge_chunks(extensions.vector, integer, uuid) to authenticated;

comment on function public.match_knowledge_chunks(extensions.vector, integer, uuid) is
  'Returns semantically similar knowledge chunks only from the caller authenticated organization. Requires embeddings generated with text-embedding-3-small.';
