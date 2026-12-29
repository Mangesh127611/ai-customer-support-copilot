# Supabase setup

This project uses Supabase Auth, PostgreSQL, Row Level Security (RLS), private Storage, and pgvector.

## 1. Create a Supabase project

Create a project in the Supabase dashboard. Keep the database password in a password manager; do not commit it or paste it into chat.

## 2. Apply the schema migrations in order

In the Supabase dashboard, open **SQL Editor**, create a new query for each migration, and run these files in order:

1. `supabase/migrations/202612280001_initial_multitenant_schema.sql`
2. `supabase/migrations/202612290001_immutable_tenant_ownership.sql`
3. `supabase/migrations/202612290002_knowledge_base_text_search.sql`
4. `supabase/migrations/202612290003_semantic_knowledge_search.sql`
5. `supabase/migrations/202612290004_knowledge_embedding_backfill.sql`

The migrations add the multi-tenant schema, ownership protections, private knowledge-file storage and full-text search, tenant-scoped vector search, and a restricted owner/admin embedding backfill. They are designed to preserve existing sample records.

If you have already applied a migration, do not run it again blindly; some policy and trigger creation statements are not intended to be repeated manually.

## 3. Configure Auth

In **Authentication → Providers**, enable Email. Configure the Preview site's allowed redirect URLs for testing. Set the final Production site URL only during an approved production release.

The database trigger creates a private workspace and owner profile for each newly registered Auth user. User-controlled signup metadata cannot assign a role or join an existing tenant.

## 4. Configure Vercel Preview variables

Required for authentication and database access:

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key (preferred), or `NEXT_PUBLIC_SUPABASE_ANON_KEY` for legacy projects.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: server-side chat rate limiting.

Optional:

- `OPENAI_API_KEY`: server-only OpenAI key for text embeddings and grounded AI response generation.

Do not add a `NEXT_PUBLIC_` prefix to secret keys. Never put secret values in Git, screenshots, or chat messages. The current application uses the authenticated Supabase session and publishable/anon key; do not add a service-role key unless a future reviewed server feature specifically requires it.

## 5. OpenAI is optional

Without `OPENAI_API_KEY`, knowledge ingestion and Postgres full-text search remain available, and chat uses its safe fallback path. Semantic embeddings and generated AI answers are unavailable until a valid OpenAI API key with available API credits is configured.

OpenAI API billing is separate from a ChatGPT subscription. Do not enable automatic recharge unless you explicitly want it. Keep the key only in Vercel's server-side environment variables; never paste it into the app's browser code or chat.

When a key is configured, new knowledge chunks can be embedded automatically. Existing chunks can be processed by the owner/admin-only **Generate missing embeddings** action in batches of up to 10. If the API key is unavailable or has no credits, skip this action; full-text search remains the fallback.

## 6. Important security notes

- RLS is enabled on tenant-owned tables; this must still be verified with authenticated users from separate workspaces.
- Tenant identity is derived from the authenticated user's profile, not a browser-supplied organization ID.
- Conversation creator/tenant, knowledge-document uploader/tenant, and knowledge-chunk content/ownership fields are protected against unauthorized changes.
- The vector search function is SECURITY INVOKER and filters by the current workspace.
- A Supabase service-role key bypasses RLS and is not required by the current authenticated request flow. Never expose one to a browser.
- The migrations do not delete or alter existing sample records.

## 7. Verify tenant isolation before Production

Use two independently registered test accounts, each with a different organization name. Then open the Supabase SQL Editor and run:

`supabase/tests/tenant_rls_smoke_test.sql`

Follow the numbered instructions in that script. It checks RLS flags and installed policies and provides authenticated-role checks. Do not use the SQL Editor owner role or a service-role key as proof of isolation because privileged roles can bypass RLS.

Keep testing in Preview/test data. Production rollout remains gated on a separate security review, integration testing, and explicit release approval.

## 8. Knowledge Base limits

The current Knowledge Base supports pasted text and private plain-text `.txt` uploads up to 100 KB. PDF and office-file extraction are not implemented yet.
