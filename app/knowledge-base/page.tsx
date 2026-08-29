import { knowledgeBase } from "@/data/knowledge-base";

export default function KnowledgeBasePage() {
    return (
        <main className="min-h-screen bg-slate-950 px-6 py-10 text-white">
            <div className="mx-auto max-w-5xl">
                <div className="mb-8">
                    <p className="text-sm text-slate-400">Support Copilot</p>
                    <h1 className="mt-2 text-3xl font-bold">Knowledge Base</h1>
                    <p className="mt-2 text-slate-400">
                        Company-approved information used by the support assistant.
                    </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                    {knowledgeBase.map((item) => (
                        <article
                            key={item.id}
                            className="rounded-2xl border border-slate-800 bg-slate-900 p-5"
                        >
                            <div className="mb-3 flex items-center justify-between">
                                <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                                    {item.category}
                                </span>

                                <span className="text-xs text-slate-500">
                                    {item.id}
                                </span>
                            </div>

                            <h2 className="text-lg font-semibold">{item.question}</h2>

                            <p className="mt-3 text-sm leading-6 text-slate-400">
                                {item.answer}
                            </p>

                            <div className="mt-4 flex flex-wrap gap-2">
                                {item.keywords.map((keyword) => (
                                    <span
                                        key={keyword}
                                        className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-500"
                                    >
                                        {keyword}
                                    </span>
                                ))}
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </main>
    );
}