import { knowledgeBase, KnowledgeItem } from "@/data/knowledge-base";

export type RetrievalResult = {
    item: KnowledgeItem;
    score: number;
};

export function retrieveKnowledge(query: string): RetrievalResult[] {
    const normalizedQuery = query.toLowerCase();

    const queryWords = normalizedQuery
        .split(/\s+/)
        .map((word) => word.replace(/[?.!,]/g, ""))
        .filter(Boolean);

    return knowledgeBase
        .map((item) => {
            let score = 0;

            for (const keyword of item.keywords) {
                const normalizedKeyword = keyword.toLowerCase();

                if (normalizedQuery.includes(normalizedKeyword)) {
                    score += 2;
                }

                const keywordWords = normalizedKeyword.split(/\s+/);

                for (const word of keywordWords) {
                    if (queryWords.includes(word)) {
                        score += 1;
                    }
                }
            }

            return {
                item,
                score,
            };
        })
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score);
}