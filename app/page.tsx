"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SignOutButton from "@/app/sign-out-button";

type HistoryConversation = {
  id: string;
  status: string;
  created_at: string;
  messages: Array<{ id: string; sender: string; content: string; sources: string[] | null; confidence: number | null; feedback?: "helpful" | "not_helpful" | null }>;
};

type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  feedback?: "helpful" | "not_helpful";
  source?: string;
  category?: string;
  confidence?: number;
  escalated?: boolean;
  isError?: boolean;
};

export default function Home() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryConversation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [feedbackSavingFor, setFeedbackSavingFor] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/conversations", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load history.");
      setHistory(result.data);
      return result.data as HistoryConversation[];
    } catch (error) {
      console.error("Conversation history error:", error);
      return [];
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const items = await loadHistory();
      if (!active || !items.length) return;
      const latest = items[0];
      setConversationId(latest.id);
      setMessages(latest.messages.map((item) => ({
        id: item.id,
        role: item.sender === "assistant" ? "assistant" as const : "user" as const,
        content: item.content,
        source: Array.isArray(item.sources) ? item.sources[0] : undefined,
        confidence: item.confidence ?? undefined,
        feedback: item.feedback ?? undefined,
      })));
    })();
    return () => { active = false; };
  }, [loadHistory]);

  function openConversation(item: HistoryConversation) {
    if (loading) return;
    setHistoryOpen(false);
    setConversationId(item.id);
    setMessages(item.messages.map((message) => ({
      id: message.id,
      role: message.sender === "assistant" ? "assistant" as const : "user" as const,
      content: message.content,
      source: Array.isArray(message.sources) ? message.sources[0] : undefined,
      confidence: message.confidence ?? undefined,
      feedback: message.feedback ?? undefined,
    })));
  }

  function startNewChat() {
    setHistoryOpen(false);
    setMessages([]);
    setMessage("");
    setConversationId(null);
  }

  async function sendMessage(text?: string) {
    const userMessage = (text ?? message).trim();

    if (!userMessage || loading) return;

    setMessages((current) => [
      ...current,
      {
        role: "user",
        content: userMessage,
      },
    ]);

    setMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMessage,
          ...(conversationId ? { conversationId } : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Something went wrong");
      }

      if (typeof result.data.conversationId === "string") {
        setConversationId(result.data.conversationId);
      }

      setMessages((current) => [
        ...current,
        {
          id: result.data.messageId,
          role: "assistant",
          content: result.data.answer,
          source: result.data.sources?.[0],
          category: result.data.category,
          confidence: result.data.confidence,
          escalated: result.data.escalated,
        },
      ]);

      void loadHistory();
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "We couldn't process your request right now. Please try again.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }

  }

  async function sendFeedback(messageId: string, rating: "helpful" | "not_helpful") {
    if (feedbackSavingFor === messageId) return;
    setFeedbackSavingFor(messageId);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, rating }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not save feedback.");
      const storedRating = result.data?.rating === "not_helpful" ? "not_helpful" : "helpful";
      setMessages((current) => current.map((item) => item.id === messageId ? { ...item, feedback: storedRating } : item));
    } catch (error) {
      console.error("Feedback error:", error);
    } finally {
      setFeedbackSavingFor(null);
    }
  }

  function retryLastMessage() {
    const lastUserMessage = [...messages]
      .reverse()
      .find((item) => item.role === "user");

    if (!lastUserMessage || loading) return;

    setMessages((current) => {
      const lastErrorIndex = current.findLastIndex(
        (item) => item.role === "assistant" && item.isError
      );

      if (lastErrorIndex === -1) return current;

      return current.slice(0, lastErrorIndex);
    });

    sendMessage(lastUserMessage.content);

  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="flex min-h-screen">

        <aside className="hidden w-72 border-r border-slate-800 bg-slate-900/80 p-6 md:block">

          <div className="mb-8">
            <div className="mb-2 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg font-bold text-slate-950">
                SC
              </div>

              <div>
                <h1 className="font-bold">
                  Support Copilot
                </h1>

                <p className="text-xs text-slate-500">
                  AI Customer Support
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={startNewChat}
            className="mb-6 w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
          >
            + New Chat
          </button>

          <nav className="space-y-2">

            <button
              onClick={() => {
                router.push("/");
              }}
              className="flex w-full items-center gap-3 rounded-xl bg-slate-800 px-4 py-3 text-left text-sm font-medium"
            >
              <span>💬</span>
              AI Chat
            </button>

            <button
              onClick={() => {
                router.push("/knowledge-base");
              }}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <span>📚</span>
              Knowledge Base
            </button>

            <button
              onClick={() => {
                router.push("/analytics");
              }}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <span>📊</span>
              Analytics
            </button>

          </nav>

          <div className="mt-6">
            <SignOutButton />
          </div>

          <div className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Recent chats</h2>
              <button onClick={() => void loadHistory()} className="text-xs text-slate-500 hover:text-white">Refresh</button>
            </div>
            {historyLoading ? <p className="text-xs text-slate-500">Loading...</p> :
              history.length === 0 ? <p className="text-xs text-slate-500">No saved chats yet.</p> :
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {history.map((item) => (
                  <button key={item.id} onClick={() => openConversation(item)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs transition hover:bg-slate-800 ${conversationId === item.id ? "bg-slate-800 text-white" : "text-slate-400"}`}>
                    <span className="block truncate">{item.messages[item.messages.length - 1]?.content ?? "New conversation"}</span>
                    <span className="mt-1 block text-[10px] text-slate-600">{new Date(item.created_at).toLocaleDateString()} · {item.status}</span>
                  </button>
                ))}
              </div>}
          </div>

          <div className="mt-10 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-400" />
              <span className="text-xs font-medium text-green-400">
                System Online
              </span>
            </div>

            <p className="text-xs leading-5 text-slate-500">
              Support Copilot is ready to answer customer questions.
            </p>
          </div>

        </aside>

        <section className="flex min-w-0 flex-1 flex-col">

          <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-4 py-4 sm:px-6 sm:py-5">

            <div>
              <h2 className="text-lg font-semibold">
                AI Customer Support
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Intelligent support assistant
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setHistoryOpen(true); void loadHistory(); }}
                aria-label="Open conversation history"
                aria-expanded={historyOpen}
                className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 active:bg-slate-700">
                History
              </button>
              <div className="flex items-center gap-2 rounded-full border border-green-900/50 bg-green-950/30 px-3 py-1.5 text-xs text-green-400">
              <span className="h-2 w-2 rounded-full bg-green-400" />
                Online
              </div>
            </div>

          </header>

          {historyOpen && (
            <div className="fixed inset-0 z-[100] bg-slate-950/95 p-5" role="dialog" aria-modal="true" aria-label="Conversation history">
              <div className="mx-auto flex h-full max-w-lg flex-col">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-semibold">History</h2>
                    <p className="mt-1 text-xs text-slate-500">Your recent workspace conversations</p>
                  </div>
                  <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close history"
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">Close</button>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto py-4">
                  {historyLoading ? <p className="text-sm text-slate-400">Loading history...</p> :
                    history.length === 0 ? <p className="text-sm text-slate-400">No saved conversations yet.</p> :
                    history.map((item) => (
                      <button type="button" key={item.id} onClick={() => openConversation(item)} disabled={loading}
                        className={`w-full rounded-xl border border-slate-800 px-4 py-3 text-left transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50 ${conversationId === item.id ? "bg-slate-900 text-white" : "text-slate-300"}`}>
                        <span className="block truncate text-sm">{item.messages[item.messages.length - 1]?.content ?? "New conversation"}</span>
                        <span className="mt-1 block text-xs text-slate-500">{new Date(item.created_at).toLocaleString()} · {item.status}</span>
                      </button>
                    ))}
                </div>
                <button type="button" onClick={() => void loadHistory()} disabled={historyLoading}
                  className="rounded-xl border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50">Refresh history</button>
              </div>
            </div>
          )}

          <div className="flex flex-1 flex-col p-4 sm:p-6">

            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">

              {messages.length === 0 ? (

                <div className="flex flex-1 flex-col items-center justify-center py-10">

                  <div className="mb-10 max-w-2xl text-center">

                    <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900 text-2xl">
                      ✨
                    </div>

                    <h3 className="text-3xl font-bold tracking-tight sm:text-4xl">
                      How can I help your customers?
                    </h3>

                    <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-400">
                      Ask a customer support question and let the AI
                      assistant find the most relevant answer from your
                      knowledge base.
                    </p>

                  </div>

                  <div className="grid w-full gap-3 sm:grid-cols-2">

                    {[
                      "How do I reset my password?",
                      "How do I get started with the service?",
                      "What should I do if a feature is not working?",
                      "How can I contact a human support agent?",
                    ].map((question) => (

                      <button
                        key={question}
                        onClick={() => sendMessage(question)}
                        disabled={loading}
                        className="group rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-slate-600 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                          Suggested question
                        </div>

                        <div className="text-sm font-medium text-slate-200 group-hover:text-white">
                          {question}
                        </div>
                      </button>

                    ))}

                  </div>

                </div>

              ) : (

                <div className="flex-1 space-y-5 overflow-y-auto pb-6">

                  {messages.map((item, index) => (

                    <div
                      key={index}
                      className={`flex ${item.role === "user"
                          ? "justify-end"
                          : "justify-start"
                        }`}
                    >

                      <div
                        className={`max-w-[85%] rounded-2xl px-5 py-4 text-sm shadow-sm ${item.role === "user"
                            ? "bg-white text-slate-950"
                            : item.isError
                              ? "border border-red-900 bg-red-950/30 text-red-200"
                              : "border border-slate-800 bg-slate-900 text-slate-200"
                          }`}
                      >

                        <div className="leading-6">
                          {item.content}
                        </div>

                        {item.isError && (

                          <button
                            onClick={retryLastMessage}
                            disabled={loading}
                            className="mt-4 rounded-lg border border-red-800 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-900/40 disabled:opacity-50"
                          >
                            ↻ Try Again
                          </button>

                        )}

                        {item.role === "assistant" &&
                          !item.isError && (

                            <div className="mt-4 border-t border-slate-800 pt-3">

                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">

                                <span>
                                  AI Support
                                </span>

                                <span>•</span>

                                <span>
                                  Knowledge Base
                                </span>

                                {item.source && (
                                  <>
                                    <span>•</span>

                                    <span>
                                      Source: {item.source}
                                    </span>
                                  </>
                                )}

                                {item.category && (
                                  <>
                                    <span>•</span>

                                    <span>
                                      {item.category}
                                    </span>
                                  </>
                                )}

                                {typeof item.confidence ===
                                  "number" && (
                                    <>
                                      <span>•</span>

                                      <span>
                                        Confidence:{" "}
                                        {item.confidence}%
                                      </span>
                                    </>
                                  )}

                              </div>

                              {item.id && (
                                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                                  <span>Was this helpful?</span>
                                  <button onClick={() => void sendFeedback(item.id!, "helpful")} disabled={feedbackSavingFor === item.id}
                                    aria-label="This answer was helpful"
                                    className={`rounded-md border px-2 py-1 transition disabled:cursor-default ${item.feedback === "helpful" ? "border-emerald-700 text-emerald-300" : "border-slate-700 hover:text-white"}`}>👍</button>
                                  <button onClick={() => void sendFeedback(item.id!, "not_helpful")} disabled={feedbackSavingFor === item.id}
                                    aria-label="This answer was not helpful"
                                    className={`rounded-md border px-2 py-1 transition disabled:cursor-default ${item.feedback === "not_helpful" ? "border-amber-700 text-amber-300" : "border-slate-700 hover:text-white"}`}>👎</button>
                                  {item.feedback && <span>{feedbackSavingFor === item.id ? "Saving..." : "Feedback saved — you can change your rating."}</span>}
                                </div>
                              )}

                              {item.escalated && (

                                <div className="mt-3 rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-400">
                                  ⚠ Human support escalation recommended
                                </div>

                              )}

                            </div>

                          )}

                      </div>

                    </div>

                  ))}

                  {loading && (

                    <div className="flex justify-start">

                      <div className="rounded-2xl border border-slate-800 bg-slate-900 px-5 py-4">

                        <div className="flex items-center gap-2 text-sm text-slate-400">

                          <span className="h-2 w-2 animate-pulse rounded-full bg-slate-500" />

                          <span className="h-2 w-2 animate-pulse rounded-full bg-slate-500 [animation-delay:150ms]" />

                          <span className="h-2 w-2 animate-pulse rounded-full bg-slate-500 [animation-delay:300ms]" />

                          <span className="ml-1">
                            AI is thinking...
                          </span>

                        </div>

                      </div>

                    </div>

                  )}

                </div>

              )}

              <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-lg">

                <div className="flex items-center gap-2">

                  <input
                    value={message}
                    onChange={(e) =>
                      setMessage(e.target.value)
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey
                      ) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                    disabled={loading}
                    placeholder="Ask a customer support question..."
                    className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm outline-none placeholder:text-slate-500 disabled:opacity-50"
                  />

                  <button
                    onClick={() => sendMessage()}
                    disabled={
                      loading || !message.trim()
                    }
                    className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {loading ? "..." : "Send"}
                  </button>

                </div>

              </div>

              <p className="mt-3 text-center text-xs text-slate-600">
                AI-generated responses should be reviewed for accuracy.
              </p>

            </div>

          </div>

        </section>

      </div>
    </main>

  );
}