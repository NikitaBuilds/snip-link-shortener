import type { Metadata } from "next";
import NextLink from "next/link";
import { Plus } from "lucide-react";
import { LinksList } from "@/components/dashboard/links-list";

export const metadata: Metadata = { title: "Your links" };

export default function DashboardPage() {
  return (
    <main className="flex flex-1 flex-col items-center bg-zinc-50 px-6 pt-16 pb-16 dark:bg-black">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Your links
          </h1>
          <NextLink
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,transform] hover:bg-zinc-800 active:scale-[0.97] dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Plus className="size-4" aria-hidden />
            New link
          </NextLink>
        </header>
        {/* Client component: data loads in the browser through RLS, so the shell prerenders. */}
        <LinksList />
      </div>
    </main>
  );
}
