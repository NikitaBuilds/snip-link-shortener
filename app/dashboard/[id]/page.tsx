import { Suspense } from "react";
import type { Metadata } from "next";
import NextLink from "next/link";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { LinkStats, LinkStatsSkeleton } from "@/components/dashboard/link-stats";
import { EmptyState } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Link stats" };

export default function LinkStatsPage({ params }: PageProps<"/dashboard/[id]">) {
  return (
    <main className="flex flex-1 flex-col items-center bg-zinc-50 px-6 pt-16 pb-16 dark:bg-black">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-3">
          <NextLink
            href="/dashboard"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:hover:text-zinc-50"
          >
            <ArrowLeft className="size-4" aria-hidden />
            All links
          </NextLink>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Link stats
          </h1>
        </header>
        {/* params is request data: read it under Suspense so the shell still prerenders. */}
        <Suspense fallback={<LinkStatsSkeleton />}>
          <StatsForParams params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function StatsForParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) {
    return (
      <EmptyState
        title="Link not found"
        body="This link doesn't exist, was deleted, or belongs to another browser session."
      />
    );
  }
  return <LinkStats id={id} />;
}
