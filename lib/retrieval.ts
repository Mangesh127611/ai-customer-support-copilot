import { knowledgeBase, KnowledgeItem } from "@/data/knowledge-base";

export type RetrievalResult = {
    item: KnowledgeItem;
    score: number;
};

const LOW_SIGNAL_WORDS = new Set([
    "the", "and", "for", "are", "you", "your", "how", "what", "can", "does",
    "this", "that", "with", "from", "have", "has", "was", "were", "will",
    "would", "could", "should", "please", "help", "want", "need",
]);

export function retrieveKnowledge(query: string): RetrievalResult[] {
    const normalizedQuery = query.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const queryWords = new Set(
        normalizedQuery.split(/\s+/).filter((word) => word.length >= 3 && !LOW_SIGNAL_WORDS.has(word)),
    );

    if (!queryWords.size) return [];

    return knowledgeBase
        .map((item) => {
            let score = 0;
            for (const keyword of item.keywords) {
                const normalizedKeyword = keyword.toLowerCase().trim();
                if (normalizedQuery.includes(normalizedKeyword)) score += 4;

                for (const word of normalizedKeyword.split(/\s+/)) {
                    if (word.length >= 3 && queryWords.has(word)) score += 2;
                }
            }
            return { item, score };
        })
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score);
}
