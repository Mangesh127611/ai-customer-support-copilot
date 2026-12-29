import { NextResponse } from "next/server";
import { retrieveKnowledge } from "@/lib/retrieval";
import { checkChatRateLimit } from "@/lib/rate-limit";

const CONFIDENCE_THRESHOLD = 40;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;

async function readLimitedBody(
    request: Request
): Promise<{ text: string; tooLarge: boolean }> {
    const contentLength = request.headers.get("content-length");
    if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REQUEST_BYTES) {
        return { text: "", tooLarge: true };
    }

    if (!request.body) {
        return { text: "", tooLarge: false };
    }

    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            totalBytes += value.byteLength;
            if (totalBytes > MAX_REQUEST_BYTES) {
                await reader.cancel();
                return { text: "", tooLarge: true };
            }

            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }

    const body = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
    }

    return { text: new TextDecoder().decode(body), tooLarge: false };
}

export async function POST(request: Request) {
    const rateLimit = await checkChatRateLimit(request);
    if (!rateLimit.allowed) {
        if ("retryAfter" in rateLimit) {
            return NextResponse.json(
                { success: false, error: "Too many requests. Please try again shortly." },
                {
                    status: 429,
                    headers: { "Retry-After": String(rateLimit.retryAfter) },
                }
            );
        }

        return NextResponse.json(
            { success: false, error: "Chat service is temporarily unavailable." },
            { status: 503, headers: { "Retry-After": "30" } }
        );
    }

    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return NextResponse.json(
            { success: false, error: "Content-Type must be application/json" },
            { status: 415 }
        );
    }

    try {
        const { text: rawBody, tooLarge } = await readLimitedBody(request);

        if (tooLarge) {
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
