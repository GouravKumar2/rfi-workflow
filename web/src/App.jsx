
import { useEffect, useState } from "react";

export default function App() {
  const [apiStatus, setApiStatus] = useState("checking");

  useEffect(() => {
    let active = true;

    async function checkApi() {
      try {
        const response = await fetch("/api/health");

        if (!response.ok) {
          throw new Error("API unavailable");
        }

        const data = await response.json();

        if (active) {
          setApiStatus(data.database === "connected" ? "connected" : "error");
        }
      } catch {
        if (active) {
          setApiStatus("error");
        }
      }
    }

    checkApi();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              RoadFlow
            </h1>
            <p className="text-xs text-slate-500">
              RFI Management & Progress Monitoring
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2">
            <span
              className={`h-2 w-2 rounded-full ${
                apiStatus === "connected"
                  ? "bg-emerald-500"
                  : apiStatus === "checking"
                    ? "bg-amber-400"
                    : "bg-red-500"
              }`}
            />
            <span className="text-xs font-medium text-slate-600">
              {apiStatus === "connected"
                ? "System online"
                : apiStatus === "checking"
                  ? "Connecting..."
                  : "System unavailable"}
            </span>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-widest text-blue-600">
            Road Infrastructure Management
          </span>

          <h2 className="mt-4 text-4xl font-bold tracking-tight text-slate-900">
            RFI Workflow & Layer-wise Progress
          </h2>

          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            Manage inspection requests, enforce construction layer
            dependencies, and monitor road construction progress
            through verified approvals.
          </p>

          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-slate-900">
              Infrastructure initialized
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              The application shell is ready. Authentication,
              RFI workflows and progress monitoring will be
              implemented in the upcoming checkpoints.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
