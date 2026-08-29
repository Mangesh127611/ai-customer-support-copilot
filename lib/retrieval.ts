import { knowledgeBase, KnowledgeItem } from "@/data/knowledge-base";

export type RetrievalResult = {
    item: KnowledgeItem;
    score: number;
};

export function retrieveKnowledge(query: string): RetrievalResult[] {
    const normalizedQuery = query
        .toLowerCase()
        .replace(/[?.!,]/g, " ");


    const queryWords = normalizedQuery
        .split(/\s+/)
        .filter(Boolean);

    return knowledgeBase
        .map((item) => {
            let score = 0;

            for (const keyword of item.keywords) {
                const normalizedKeyword = keyword.toLowerCase().trim();

                // Exact phrase match gets the highest priority.
                if (normalizedQuery.includes(normalizedKeyword)) {
                    // Very generic keywords should not dominate the result.
                    if (
                        normalizedKeyword === "order" ||
                        normalizedKeyword === "product" ||
                        normalizedKeyword === "payment" ||
                        normalizedKeyword === "support"
                    ) {
                        score += 1;
                    } else {
                        score += 5;
                    }
                }

                // Individual word matching.
                const keywordWords = normalizedKeyword.split(/\s+/);

                for (const word of keywordWords) {
                    if (queryWords.includes(word)) {
                        if (
                            word === "order" ||
                            word === "product" ||
                            word === "payment" ||
                            word === "support"
                        ) {
                            score += 1;
                        } else {
                            score += 2;
                        }
                    }
                }
            }

            // Strong intent signals.
            if (
                item.category === "Refunds" &&
                (
                    normalizedQuery.includes("payment was deducted") ||
                    normalizedQuery.includes("payment deducted") ||
                    normalizedQuery.includes("charged") ||
                    normalizedQuery.includes("money was deducted") ||
                    normalizedQuery.includes("payment failed") ||
                    normalizedQuery.includes("order was not confirmed")
                )
            ) {
                score += 15;
            }

            if (
                item.category === "Orders" &&
                (
                    normalizedQuery.includes("track my order") ||
                    normalizedQuery.includes("track order") ||
                    normalizedQuery.includes("where is my order") ||
                    normalizedQuery.includes("order status")
                )
            ) {
                score += 15;
            }

            if (
                item.category === "Returns" &&
                (
                    normalizedQuery.includes("return my order") ||
                    normalizedQuery.includes("return an order") ||
                    normalizedQuery.includes("return policy")
                )
            ) {
                score += 15;
            }

            return {
                item,
                score,
            };
        })
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score);


}
