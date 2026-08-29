import { NextResponse } from "next/server";
import { retrieveKnowledge } from "@/lib/retrieval";

const CONFIDENCE_THRESHOLD = 40;

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const message = body?.message?.trim();

        if (!message) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Message is required",
                },
                { status: 400 }
            );
        }

        const results = retrieveKnowledge(message);
        const bestMatch = results[0];

        if (!bestMatch) {
            return NextResponse.json({
                success: true,
                data: {
                    answer:
                        "I don't have enough information to answer this accurately. Please contact a human support agent.",
                    sources: [],
                    category: "Unknown",
                    confidence: 0,
                    escalated: true,
                },
            });
        }

        const confidence = Math.min(
            Math.round(
                (bestMatch.score / bestMatch.item.keywords.length) * 100
            ),
            100
        );

        if (confidence < CONFIDENCE_THRESHOLD) {
            return NextResponse.json({
                success: true,
                data: {
                    answer:
                        "I'm not confident enough to answer this accurately. I recommend escalating this conversation to a human support agent.",
                    sources: [bestMatch.item.id],
                    category: bestMatch.item.category,
                    confidence,
                    escalated: true,
                },
            });
        }

        return NextResponse.json({
            success: true,
            data: {
                answer: bestMatch.item.answer,
                sources: results.slice(0, 3).map((result) => result.item.id),
                category: bestMatch.item.category,
                confidence,
                escalated: false,
            },
        });
    } catch (error) {
        console.error("Chat API Error:", error);

        return NextResponse.json(
            {
                success: false,
                error: "Unable to process your request.",
            },
            { status: 500 }
        );
    }
}