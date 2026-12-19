"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900 antialiased">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Application recovery required
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            An unexpected error interrupted EvidenceIQ. Reload the view to continue.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Reload EvidenceIQ
          </button>
        </div>
      </body>
    </html>
  );
}
