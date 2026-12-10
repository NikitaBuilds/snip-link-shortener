import { Suspense } from "react";
import type { Metadata } from "next";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a link" };

export default function ReportPage({ searchParams }: PageProps<"/report">) {
  return (
    <main className="flex flex-1 flex-col items-center bg-zinc-50 px-6 pt-24 pb-16 dark:bg-black">
      <div className="flex w-full max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Report a link
          </h1>
          <p className="text-pretty text-zinc-600 dark:text-zinc-400">
            Seen a short link used for phishing, malware or spam? Tell us and we&apos;ll review it.
          </p>
        </div>
        {/* searchParams is request data: the empty form is the static shell, the prefilled one streams in. */}
        <Suspense fallback={<ReportForm defaultCode="" />}>
          <PrefilledReportForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function PrefilledReportForm({ searchParams }: Pick<PageProps<"/report">, "searchParams">) {
  const { code } = await searchParams;
  const value = Array.isArray(code) ? code[0] : code;
  return <ReportForm defaultCode={value?.slice(0, 200) ?? ""} />;
}
