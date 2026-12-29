# AI Customer Support Copilot

An e-commerce customer support application built with Next.js, TypeScript, and Tailwind CSS.

## Overview

AI Customer Support Copilot is a customer support application designed for e-commerce businesses.

The application uses a structured knowledge base and intent-based keyword retrieval to identify the most relevant support information for a customer's question.

The system provides:

* Relevant support answers
* Support category classification
* Confidence scoring
* Source information
* Human escalation for low-confidence queries
* Error handling and retry functionality

The project is designed as an MVP demonstrating how a customer-support workflow can be structured for an e-commerce environment.

## Features

* Customer support chat
* E-commerce support knowledge base
* Intent-based keyword retrieval
* Support category classification
* Confidence scoring
* Human escalation
* Source tracking
* Loading states
* Error states
* Retry functionality
* New Chat functionality
* Knowledge Base dashboard
* Analytics dashboard
* Responsive UI
* Server-side API architecture
* Production deployment with Vercel

## Current Supported Support Areas

The current knowledge base covers core e-commerce support scenarios:

* Returns
* Order tracking
* Delivery
* Refunds
* Human support escalation

The knowledge base can be extended with additional support intents and business policies.

## How It Works

1. The customer enters a support question.
2. The frontend sends the question to the `/api/chat` endpoint.
3. The backend normalizes the customer query.
4. The retrieval layer compares the query against knowledge-base keywords.
5. Matching knowledge items are scored based on keyword and intent matches.
6. The highest-scoring result is selected.
7. A confidence score is calculated.
8. If the confidence is below the configured threshold, the system recommends human escalation.
9. Otherwise, the relevant knowledge-base answer is returned to the customer.
10. The response includes the category, confidence score, and source information.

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
* Keyword-based intent matching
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

The chat endpoint accepts a customer support question and returns the most relevant knowledge-base response.

Example request:

{
"message": "What is your return policy?"
}

Example response structure:

{
"success": true,
"data": {
"answer": "Eligible products can be returned within 30 days of delivery.",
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

Knowledge items are stored in:

data/knowledge-base.ts

Each knowledge item contains:

* ID
* Category
* Question
* Answer
* Keywords

The knowledge base can be expanded by adding new support intents and their associated keywords and answers.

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

This version is an MVP and currently uses structured knowledge-base retrieval rather than a full Large Language Model or vector-database RAG pipeline.

Current limitations include:

* Limited knowledge-base coverage
* Keyword-based retrieval
* No persistent conversation history
* No authentication
* No persistent customer/order database
* No real-time order integration
* No vector database
* No generative LLM response layer

These limitations are intentionally documented as areas for future product development.

## Future Improvements

* Large Language Model integration
* Vector database integration
* Semantic search
* Advanced RAG pipeline
* Persistent conversation history
* Authentication and role-based access
* Real customer/order data integration
* Agent handoff workflow
* Customer feedback and response rating
* Multi-language support
* Automated evaluation pipeline
* Real-time analytics
* Support ticket integration

## Product Goal

The long-term goal is to evolve the MVP into an AI-powered e-commerce customer support copilot capable of retrieving trusted business information, understanding customer intent, assisting support teams, and escalating complex cases to human agents.

## Author

Mangesh Shinde

## License

This project is intended as a portfolio and learning project.


## Supabase multi-tenant foundation

A Supabase schema migration is available at `supabase/migrations/202612280001_initial_multitenant_schema.sql`. It adds organization-scoped profiles, conversations, messages, knowledge documents, vector chunks, analytics events, Row Level Security policies, and tenant-scoped vector search.

Follow [docs/SUPABASE-SETUP.md](docs/SUPABASE-SETUP.md) to apply the migration and configure Preview environment variables. The migration is additive and does not remove existing sample records. Authentication UI and application-level Supabase wiring are separate follow-up milestones; do not treat the schema alone as a completed login or RAG implementation.
