export type KnowledgeItem = {
    id: string;
    category: string;
    question: string;
    answer: string;
    keywords: string[];
};

export const knowledgeBase: KnowledgeItem[] = [
    {
        id: "kb-001",
        category: "Returns",
        question: "What is the return policy?",
        answer:
            "Eligible products can be returned within 30 days of delivery. Products should be unused and in their original condition.",
        keywords: ["return", "returns", "policy", "product"],
    },
    {
        id: "kb-002",
        category: "Orders",
        question: "How can I track my order?",
        answer:
            "Customers can track their order using the order ID from the Orders section.",
        keywords: ["track", "tracking", "order", "shipment"],
    },
    {
        id: "kb-003",
        category: "Delivery",
        question: "How long does delivery take?",
        answer:
            "Standard delivery usually takes 3–5 business days. Delivery time can vary depending on the customer's location.",
        keywords: [
            "delivery",
            "shipping",
            "shipment",
            "package",
            "arrive",
            "arrival",
            "deliver",
            "delivered",
            "when will",
            "how long",
        ],
    },
    {
        id: "kb-004",
        category: "Refunds",
        question: "How do I request a refund?",
        answer:
            "Refunds are processed after the returned product is inspected. Approved refunds are generally credited to the original payment method.",
        keywords: ["refund", "money", "refunds", "payment"],
    },
    {
        id: "kb-005",
        category: "Human Support",
        question: "How can I contact a human support agent?",
        answer:
            "Customers can request escalation to a human support agent when the AI assistant cannot resolve their issue.",
        keywords: ["human", "agent", "support", "escalation"],
    },
];
