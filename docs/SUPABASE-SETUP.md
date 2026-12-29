# Supabase setup

This project uses Supabase Auth, PostgreSQL, RLS, and pgvector.

## 1. Create a Supabase project

Create a project in the Supabase dashboard. Keep the database password in a password manager; do not commit it or paste it into chat.

## 2. Apply the schema migrations

In the Supabase dashboard, open **SQL Editor**, create a new query, and run these files in order:

1. `supabase/migrations/202612280001_initial_multitenant_schema.sql`
2. `supabase/migrations/202612290001_immutable_tenant_ownership.sql`

The first migration creates organization-scoped profiles, conversations, messages, knowledge documents, vector chunks, analytics events, RLS policies, and an organization-scoped vector search function. The second prevents authenticated users from changing a conversation's tenant/creator or a knowledge document's tenant/uploader after creation.

## 3. Configure Auth

In **Authentication → Providers**, enable Email. Configure the production site URL and allowed redirect URLs for the eventual deployed application. Keep email confirmation enabled for real customer deployments.

The database trigger creates a new private workspace and owner profile for each newly registered Auth user. User-controlled signup metadata cannot assign a role or join an existing tenant.

## 4. Configure Vercel Preview variables

Add these variables to the **Preview** environment first:

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key (preferred), or `NEXT_PUBLIC_SUPABASE_ANON_KEY` for legacy projects. This public key is designed for browser use and is protected by RLS.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase secret/service-role key. Server-side only; it bypasses RLS and must never be sent to a browser.
- `OPENAI_API_KEY`: server-side OpenAI key for embeddings and answer generation in a later RAG milestone.

Keep the existing Upstash variables for rate limiting. Never put secret values in Git, source code, screenshots, or chat messages. Do not use a `NEXT_PUBLIC_` prefix for service-role or OpenAI keys.

## 5. Important security notes

- RLS is enabled on every tenant-owned table.
- Tenant identity is derived from the authenticated user's profile, not from a client-supplied organization ID.
- The schema intentionally does not grant browser-side delete privileges or role/tenant mutation privileges.
- Conversation creator/tenant and knowledge-document uploader/tenant fields are immutable after insert.
- The service-role key bypasses RLS. Any future server code using it must authenticate the user and authorize the requested organization before every operation.
- The migration is a schema foundation, not a completed application integration. Storage upload policies, document processing, embeddings, and RAG API wiring remain subsequent implementation steps.

## 6. Existing data

These migrations create new objects and triggers; they do not delete or alter existing sample records.

## 7. Verify tenant isolation before production

Use two test accounts that you control, each registered with a different organization name. Then open the Supabase SQL Editor and run:

`supabase/tests/tenant_rls_smoke_test.sql`

Follow the numbered instructions in that script. It checks RLS flags and installed policies, confirms each signup has its own owner profile/workspace, and provides authenticated-role checks that must not reveal the other test user's organization or profile.

Do not use the SQL Editor owner role alone as proof of isolation: table owners can bypass RLS. Do not use a service-role key for these tests because it bypasses RLS. Keep this test in Preview/test data only.

## Knowledge base text search migration

After the new knowledge-base text ingestion code is reviewed, apply
`supabase/migrations/202612290002_knowledge_base_text_search.sql` in the Supabase
SQL Editor. It adds a GIN full-text index, owner/admin document deletion policy, and a
private `workspace-knowledge` Storage bucket with organization-scoped object
policies. The knowledge-base API accepts pasted text or plain `.txt` files up
to 100 KB, stores uploads under organization/user paths, and indexes bounded
text chunks in `kb_chunks`. Workspace ownership is derived from the authenticated
profile, not request data. PDF and office-file extraction are not included yet.

## Optional OpenAI response generation

Set `OPENAI_API_KEY` as a server-only Vercel environment variable for the
Preview environment. Do not use a `NEXT_PUBLIC_` prefix. When configured, the
chat route uses `gpt-4o-mini` with retrieved workspace content as reference
material. Without the key, the application uses its safe fallback response
path. Test with non-sensitive sample knowledge before enabling for customers.
