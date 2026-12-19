"use client";

export default function AdminGlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100 antialiased">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 text-center shadow-xl">
          <h2 className="text-lg font-semibold text-white">
            Platform Console recovery
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            An unexpected error interrupted the Platform Admin console.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Reload Console
          </button>
        </div>
      </body>
    </html>
  );
}
