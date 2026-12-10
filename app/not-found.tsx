import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Link not found" };

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-zinc-50 px-6 text-center dark:bg-black">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        This link doesn&apos;t go anywhere
      </h1>
      <p className="max-w-sm text-pretty text-zinc-600 dark:text-zinc-400">
        It may have been mistyped, turned off, or it has expired.
      </p>
      <Link
        href="/"
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,transform] hover:bg-zinc-800 active:scale-[0.97] dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        Make a short link
      </Link>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Got this link somewhere suspicious?{" "}
        <Link
          href="/report"
          className="font-medium text-zinc-700 underline underline-offset-4 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-50"
        >
          Report it
        </Link>
      </p>
    </main>
  );
}
