# AI Customer Support Copilot

A multi-tenant AI customer-support workspace built with Next.js, TypeScript, Tailwind CSS, and Supabase. It is designed for service businesses, SaaS teams, agencies, and support operations; each workspace owner adds approved business-specific support content.

## Overview

AI Customer Support Copilot is a configurable customer-support service for businesses that assist customers with services, subscriptions, appointments, onboarding, billing, account access, and general enquiries. It does not assume a physical-product catalogue or a specific industry.

The application uses authenticated workspaces, tenant-scoped Postgres data, editable text knowledge documents, hybrid semantic and full-text retrieval, and optional Ollama response generation grounded in the retrieved workspace content.

The system provides:

* Relevant support answers
* Support category classification
* Confidence scoring
* Source information
* Human escalation for low-confidence queries
* Error handling and retry functionality

The project is an extensible MVP demonstrating a secure, tenant-aware customer-support workflow that can be configured for different service businesses.

## Features

* Customer support chat
* Business-specific support knowledge base
* Hybrid semantic and full-text knowledge retrieval
* Optional OpenAI text embeddings and tenant-scoped semantic retrieval, with full-text fallback
* Support category classification
* Confidence scoring
* Human escalation
* Source tracking
* Loading states
* Error states
* Retry functionality
* New Chat functionality
* Authenticated signup, login, and sign out
* Workspace-level data isolation with Supabase RLS
* Tenant-scoped conversation and message persistence
* Tenant-scoped pasted-text and private .txt knowledge ingestion, chunking, and full-text search
* Owner/admin knowledge document deletion
* Optional grounded Ollama response generation
* Database-backed workspace analytics and response helpfulness feedback
* Knowledge Base dashboard
* Analytics dashboard
* Responsive UI
* Server-side API architecture
* Supabase Auth, Postgres, and Row Level Security
* Optional Ollama chat completions
* Production deployment with Vercel

## Current Supported Support Areas

The starter knowledge base demonstrates common support scenarios that workspace owners can replace with their own approved policies:

* Account access and onboarding
* Service setup and troubleshooting
* Subscription and billing questions
* Workspace policies and FAQs
* Human support escalation

The knowledge base can be extended with additional support intents and business policies.

## How It Works

1. A signed-in team member enters a support question.
2. The chat API resolves the user and workspace from the server-side Supabase session.
3. The question and response are stored against that workspace.
4. The API searches only that workspace's approved knowledge chunks, preferring tenant-scoped semantic retrieval when embeddings are available and falling back to full-text search.
5. If `OLLAMA_BASE_URL` is configured and workspace content matches, Ollama generates a grounded response; otherwise a safe text/static fallback is used.
6. Low-confidence or unmatched questions are recommended for human escalation.
7. Source labels, confidence, escalation state, and analytics events are persisted.

## Architecture

Customer
↓
Next.js Frontend
↓
Chat API
↓
Query Normalization
↓
Knowledge Retrieval
↓
Intent / Keyword Matching
↓
Confidence Scoring
↓
Answer or Human Escalation

## Tech Stack

### Frontend

* Next.js
* React
* TypeScript
* Tailwind CSS

### Backend

* Next.js API Routes
* TypeScript
* Server-side request handling

### Support Intelligence

* Knowledge-base retrieval
* Optional vector embeddings and semantic matching
* Full-text fallback
* Confidence scoring
* Rule-based escalation
* Source tracking

## Project Structure

app/

* page.tsx
* analytics/
* knowledge-base/
* api/

  * chat/

    * route.ts

data/

* knowledge-base.ts

lib/

* retrieval.ts

docs/

* PRD.md
* API-SPEC.md
* TECHNICAL-REQUIREMENTS.md
* USER-STORIES.md
* AI-EVALUATION.md
* PRODUCT-METRICS.md

## Getting Started

### Install Dependencies

npm install

### Start Development Server

npm run dev

Open:

http://localhost:3000

## API

### POST /api/chat

The chat endpoint accepts a customer support question and returns the most relevant knowledge-base response grounded in workspace-approved service content.

Example request:

{
"message": "What is your service cancellation policy?"
}

Example response structure:

{
"success": true,
"data": {
"answer": "The answer is generated from the workspace's approved service policy.",
"sources": ["kb-001"],
"category": "Returns",
"confidence": 80,
"escalated": false
}
}

## Confidence and Escalation

The application uses a confidence threshold to determine whether a retrieved answer is reliable enough to return.

When confidence is below the configured threshold, the system does not provide a potentially unreliable answer.

Instead, it recommends escalation to a human support agent.

This approach is designed to reduce unsupported responses and provide a safer fallback for uncertain customer queries.

## Knowledge Base

Signed-in workspace members can paste content or upload private plain-text `.txt` files up to 100 KB from the Knowledge Base screen. The API validates and chunks content, saves document metadata and indexed chunks in Supabase, and stores uploaded files in a private tenant-scoped Storage bucket. Owners and admins can delete documents. Reads and writes are scoped to the authenticated workspace through RLS and server-derived organization IDs. When `OPENAI_API_KEY` is configured, new chunks receive `text-embedding-3-small` embeddings and chat queries use the tenant-scoped `match_knowledge_chunks` RPC. If embedding generation is unavailable, Postgres full-text search remains the fallback. PDF/office-file extraction is not yet implemented.

## Environment configuration

The app requires the public Supabase project URL and publishable/anon key for authentication. Configure `OLLAMA_BASE_URL` and `OLLAMA_MODEL` on the server to enable grounded generative answers without a paid OpenAI chat API. The Ollama endpoint must be reachable from the deployed server; `localhost` on your personal PC will not work for Vercel production. Without Ollama configured, the chat uses its safe knowledge-retrieval fallback. `OPENAI_API_KEY` remains optional for embeddings only. Never expose secret keys through `NEXT_PUBLIC_*` variables.

## Analytics

The application includes an analytics dashboard designed to provide visibility into customer-support interactions and system behavior.

## Production Deployment

The application is deployed using Vercel.

The project can also be built locally using:

npm run build

## Security

Environment files and API credentials should not be committed to source control. The project uses `.gitignore` to prevent sensitive environment files from being committed.

### Chat API rate limiting

The chat endpoint enforces an atomic Redis-backed fixed-window limit of 20 requests per client IP per 60 seconds. The counter is stored in Upstash Redis, so limits are shared across serverless function instances rather than relying on process memory. Client IP addresses are SHA-256 hashed before being used as Redis keys.

Configure these server-side environment variables in Vercel (Production, Preview, and Development as appropriate):

* `UPSTASH_REDIS_REST_URL`
* `UPSTASH_REDIS_REST_TOKEN`

Use the values from an Upstash Redis database's REST connection details. Never expose the token in client-side variables (for example, `NEXT_PUBLIC_*`) or commit real credentials. A template is provided in `.env.example`.

In production, the chat endpoint returns `503 Service Unavailable` if Redis credentials are missing or the rate-limit service cannot be reached. This is intentional fail-closed behavior: the endpoint does not silently run without its configured abuse protection. In local development, rate limiting is skipped when credentials are absent.

The limit is a basic per-IP abuse control, not a substitute for authentication, tenant-level quotas, bot protection, or a full security review.

## Current Limitations

* Knowledge ingestion supports pasted text and .txt uploads; PDF and office-file extraction are not implemented.
* Semantic retrieval requires applying `supabase/migrations/202612290003_semantic_knowledge_search.sql`; older knowledge chunks need to be re-uploaded to receive embeddings. Full-text search remains the fallback.
* Generative responses require a reachable Ollama endpoint (`OLLAMA_BASE_URL`), an installed model (`OLLAMA_MODEL`), and matching workspace knowledge.
* Customer/order APIs, external CRM/helpdesk integrations, and live agent handoff are not implemented.
* Cross-tenant isolation still needs verification with two independently confirmed user accounts; RLS being enabled alone is not proof of complete isolation.
* Production rollout remains gated on security review, integration testing, and explicit release approval.

These limitations are intentionally documented as areas for future product development.

## Future Improvements

* PDF and office-file ingestion with private object storage
* Hybrid search and RAG evaluation
* Role-based team management and invitation flows
* Real customer/order data integration
* Agent handoff workflow
* Customer feedback and response rating
* Multi-language support
* Automated evaluation pipeline
* Real-time analytics
* Support ticket integration

## Product Goal

The long-term goal is to evolve the MVP into an AI-powered customer-support copilot for service businesses, capable of retrieving trusted workspace information, understanding customer intent, assisting support teams, and escalating complex cases to human agents.

## Author

Mangesh Shinde

## License

This project is intended as a portfolio and learning project.


## Supabase multi-tenant foundation

Supabase schema migrations are available under `supabase/migrations/`. Apply the initial multi-tenant schema and subsequent migrations in filename order. The semantic-search migration adds a tenant-scoped vector retrieval RPC. These migrations are additive and preserve existing sample records.

Follow [docs/SUPABASE-SETUP.md](docs/SUPABASE-SETUP.md) to apply migrations and configure environment variables. The application includes Supabase authentication, workspace-scoped data access, knowledge ingestion, and retrieval wiring. Apply the semantic-search migration to activate vector retrieval; existing knowledge chunks need to be re-uploaded to generate embeddings.
