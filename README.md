# AI Customer Support Copilot

AI-powered customer support application built with Next.js, TypeScript, Tailwind CSS, Retrieval-Augmented Generation (RAG), and the OpenAI API.

## Overview

AI Customer Support Copilot is a practical Generative AI application designed to help customer support teams handle common customer queries.

The application retrieves relevant information from a structured knowledge base and uses an AI model to generate support responses.

It also provides confidence information and recommends human escalation when the system cannot confidently answer a customer query.

## Features

* AI-powered customer support chat
* Knowledge-base-driven responses
* Retrieval-Augmented Generation (RAG)
* Customer query classification
* Confidence scoring
* Human escalation
* Source information
* Loading and error states
* Retry functionality
* New Chat functionality
* Knowledge Base dashboard
* Analytics dashboard
* Responsive professional UI
* Secure server-side API integration

## Tech Stack

### Frontend

* Next.js
* React
* TypeScript
* Tailwind CSS

### Backend

* Next.js API Routes
* OpenAI API
* Server-side API integration

### AI

* Generative AI
* Large Language Models
* Retrieval-Augmented Generation
* Prompt Engineering
* Knowledge Base Retrieval
* Confidence-based escalation

## Application Flow

1. Customer enters a support question.
2. The frontend sends the question to the backend API.
3. The backend searches the knowledge base for relevant information.
4. Relevant context is provided to the AI model.
5. The AI generates a response using the retrieved context.
6. The application displays the answer to the customer.
7. Confidence and source information are shown when available.
8. Low-confidence cases can be escalated to human support.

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

Install dependencies:

npm install

Create a `.env.local` file in the project root and add your OpenAI API key:

OPENAI_API_KEY=your_api_key_here

Start the development server:

npm run dev

Open:

http://localhost:3000

## Environment Variables

The application uses:

OPENAI_API_KEY

Do not commit `.env.local` or your API key to GitHub.

## Production Build

To create a production build:

npm run build

The project has been tested with a successful Next.js production build.

## API

### POST /api/chat

The chat endpoint accepts a customer question and returns an AI-generated support response.

Request:

{
"message": "What is your return policy?"
}

The API processes the question using the knowledge base and AI model before returning the response.

## Project Documentation

Additional product and technical documentation is available in the `docs` directory:

* Product Requirements Document
* Technical Requirements
* API Specification
* User Stories
* AI Evaluation
* Product Metrics

## Future Improvements

* Persistent conversation history
* Authentication and role-based access
* Real-time analytics
* Vector database integration
* Advanced RAG pipeline
* Feedback and response rating system
* Agent handoff workflow
* Production deployment
* Multi-language customer support
* Automated evaluation pipeline

## Security

API credentials are stored in environment variables and should never be committed to source control.

The `.gitignore` configuration excludes environment files from the repository.

## Author

Mangesh Shinde

## License

This project is intended as a portfolio and learning project.
