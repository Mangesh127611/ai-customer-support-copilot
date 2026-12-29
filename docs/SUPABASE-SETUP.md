# Supabase setup

This project uses Supabase Auth, PostgreSQL, RLS, and pgvector.

## 1. Create a Supabase project

Create a project in the Supabase dashboard. Keep the database password in a password manager; do not commit it or paste it into chat.

## 2. Apply the schema migration

In the Supabase dashboard, open **SQL Editor**, create a new query, and run the complete SQL file:

`supabase/migrations/202612280001_initial_multitenant_schema.sql`

The migration creates organization-scoped profiles, conversations, messages, knowledge documents, vector chunks, analytics events, RLS policies, and an organization-scoped vector search function.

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
- The initial schema intentionally does not grant browser-side delete privileges or role/tenant mutation privileges.
- The service-role key bypasses RLS. Any future server code using it must authenticate the user and authorize the requested organization before every operation.
- The migration is a schema foundation, not a completed application integration. Authentication UI, protected routes, storage upload policies, document processing, embeddings, and RAG API wiring are subsequent implementation steps.

## 6. Existing data

This migration creates new tables and does not delete or alter existing sample records.
