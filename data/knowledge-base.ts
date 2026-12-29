export type KnowledgeItem = {
    id: string;
    category: string;
    question: string;
    answer: string;
    keywords: string[];
};

// Safe starter examples for an AI-enabled service business.
// Replace these with each workspace's own approved policies in Knowledge Base.
export const knowledgeBase: KnowledgeItem[] = [
    {
        id: "kb-001",
        category: "Account Access",
        question: "How do I reset my password?",
        answer: "Use the Forgot password option on the sign-in page and follow the secure reset link sent to your registered email address. If you no longer have access to that email, contact the support team for identity verification.",
        keywords: ["password", "reset", "forgot", "sign in", "login", "account access"],
    },
    {
        id: "kb-002",
        category: "Getting Started",
        question: "How do I get started with the service?",
        answer: "Sign in to your workspace, complete the initial setup steps, and add your organization's approved information to the Knowledge Base. Ask your workspace administrator if you need access or onboarding assistance.",
        keywords: ["getting started", "onboarding", "setup", "start", "workspace", "configure"],
    },
    {
        id: "kb-003",
        category: "Technical Support",
        question: "What should I do if a feature is not working?",
        answer: "Refresh the page and try again. If the issue continues, record the affected feature, the steps that caused the issue, and any visible error message, then contact the support team. Do not share passwords or secret keys.",
        keywords: ["error", "not working", "technical issue", "bug", "failed", "feature", "troubleshoot"],
    },
    {
        id: "kb-004",
        category: "Billing",
        question: "How can I ask a question about billing?",
        answer: "Contact your organization's billing administrator or the service provider's support team through the approved billing support channel. Do not send full payment-card details or security codes in chat.",
        keywords: ["billing", "invoice", "subscription", "payment", "plan", "charge"],
    },
    {
        id: "kb-005",
        category: "Human Support",
        question: "How can I contact a human support agent?",
        answer: "Ask for human support and provide a short description of the issue. If the assistant cannot find an approved answer, the conversation should be reviewed by a human support agent.",
        keywords: ["human", "agent", "person", "support", "escalation", "contact team"],
    },
];
