import { NextResponse } from "next/server";
import { retrieveKnowledge } from "@/lib/retrieval";

const CONFIDENCE_THRESHOLD = 40;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;

export async function POST(request: Request) {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return NextResponse.json(
            { success: false, error: "Content-Type must be application/json" },
            { status: 415 }
        );
    }

    try {
        const rawBody = await request.text();

        if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) {
            return NextResponse.json(
                { success: false, error: "Request body is too large" },
                { status: 413 }
            );
        }

        let body: unknown;
        try {
            body = JSON.parse(rawBody);
        } catch {
            return NextResponse.json(
                { success: false, error: "Request body must be valid JSON" },
                { status: 400 }
            );
        }

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return NextResponse.json(
                { success: false, error: "Request body must be a JSON object" },
                { status: 400 }
            );
        }

        const messageValue = (body as { message?: unknown }).message;
        if (typeof messageValue !== "string") {
            return NextResponse.json(
                { success: false, error: "Message must be a string" },
                { status: 400 }
            );
        }

        const message = messageValue.trim();
        if (!message) {
            return NextResponse.json(
                { success: false, error: "Message is required" },
                { status: 400 }
            );
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            return NextResponse.json(
                { success: false, error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer` },
                { status: 413 }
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
