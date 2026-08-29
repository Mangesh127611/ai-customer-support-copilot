"use client";

import { useEffect, useState } from "react";

type Analytics = {
    totalQuestions: number;
    answeredQuestions: number;
    escalations: number;
};

export default function AnalyticsPage() {
    const [analytics, setAnalytics] = useState<Analytics>({
        totalQuestions: 0,
        answeredQuestions: 0,
        escalations: 0,
    });

    useEffect(() => {
        const saved = localStorage.getItem("support-analytics");

        if (saved) {
            setAnalytics(JSON.parse(saved));
        }
    }, []);

    const resolutionRate =
        analytics.totalQuestions > 0
            ? Math.round(
                (analytics.answeredQuestions / analytics.totalQuestions) * 100
            )
            : 0;

    return (
        <main className="min-h-screen bg-slate-950 px-6 py-10 text-white">
            <div className="mx-auto max-w-5xl">
                <p className="text-sm text-slate-400">Support Copilot</p>

                <h1 className="mt-2 text-3xl font-bold">
                    Analytics Dashboard
                </h1>

                <p className="mt-2 text-slate-400">
                    Monitor customer-support assistant performance.
                </p>

                <div className="mt-8 grid gap-4 md:grid-cols-4">
                    <Metric
                        title="Total Questions"
                        value={analytics.totalQuestions}
                    />

                    <Metric
                        title="AI Answered"
                        value={analytics.answeredQuestions}
                    />

                    <Metric
                        title="Escalations"
                        value={analytics.escalations}
                    />

                    <Metric
                        title="Resolution Rate"
                        value={`${resolutionRate}%`}
                    />
                </div>

                <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h2 className="font-semibold">Product KPI</h2>

                    <p className="mt-2 text-sm leading-6 text-slate-400">
                        Resolution rate measures the percentage of customer questions
                        answered by the AI without requiring human escalation.
                    </p>
                </div>
            </div>
        </main>
    );
}

function Metric({
    title,
    value,
}: {
    title: string;
    value: number | string;
}) {
    return (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">{title}</p>

            <p className="mt-3 text-3xl font-bold">{value}</p>
        </div>
    );
}