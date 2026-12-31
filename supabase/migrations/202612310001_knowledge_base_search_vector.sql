-- Add an indexed tsvector column for tenant-scoped full-text knowledge retrieval.
-- Existing chunks are indexed automatically, including documents uploaded before this migration.
alter table public.kb_chunks
  add column if not exists search_vector tsvector
  generated always as (to_tsvector('english'::regconfig, content)) stored;

create index if not exists kb_chunks_search_vector_idx
  on public.kb_chunks using gin (search_vector);
