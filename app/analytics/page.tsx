"use client";

import { useCallback, useEffect, useState } from "react";

type Analytics = {
  totalQuestions: number;
  answeredQuestions: number;
  escalations: number;
  resolutionRate: number;
  feedbackCount: number;
  helpfulnessRate: number;
  averageResponseTimeMs: number | null;
};

const empty: Analytics = { totalQuestions: 0, answeredQuestions: 0, escalations: 0, resolutionRate: 0, feedbackCount: 0, helpfulnessRate: 0, averageResponseTimeMs: null };

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<Analytics>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    try {
      const response = await fetch("/api/analytics", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load analytics.");
      setAnalytics(result.data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(() => loadAnalytics()); }, [loadAnalytics]);

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Support Copilot</p>
            <h1 className="mt-2 text-3xl font-bold">Analytics Dashboard</h1>
            <p className="mt-2 text-slate-400">Workspace support performance from saved conversations.</p>
          </div>
          <button onClick={() => { setLoading(true); void loadAnalytics(); }} disabled={loading}
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-900 disabled:opacity-50">
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-900 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <Metric title="Total Questions" value={analytics.totalQuestions} loading={loading} />
          <Metric title="Resolved without Escalation" value={analytics.answeredQuestions} loading={loading} />
          <Metric title="Escalations" value={analytics.escalations} loading={loading} />
          <Metric title="Resolution Rate" value={`${analytics.resolutionRate}%`} loading={loading} />
          <Metric title="Helpfulness Rate" value={`${analytics.helpfulnessRate}%`} loading={loading} />
          <Metric title="Avg Response Time (last 500)" value={analytics.averageResponseTimeMs === null ? "—" : `${analytics.averageResponseTimeMs} ms`} loading={loading} />
        </div>

        <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="font-semibold">How resolution rate is calculated</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Responses completed without escalation divided by all recorded chat responses. Helpfulness rate is positive feedback divided by all submitted feedback. Only events belonging to your signed-in workspace are included. Total feedback received: {analytics.feedbackCount}.
          </p>
        </div>
        <p className="mt-4 text-xs text-slate-500">Metrics update from the database when you refresh this page.</p>
      </div>
    </main>
  );
}

function Metric({ title, value, loading }: { title: string; value: number | string; loading: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-3 text-3xl font-bold tabular-nums">{loading ? "—" : value}</p>
    </div>
  );
}
