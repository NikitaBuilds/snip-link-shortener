import Link from "next/link";
import { ShortenForm } from "@/components/shorten-form";

// TODO(design): implement Paper "Landing v1" › 1 Hero (sky: /sky/hero.webp, mobile /sky/hero-mobile.webp).
export function Hero() {
  return (
    <section
      id="hero"
      aria-label="Shorten a link"
      className="flex flex-col items-center px-6 pt-32 pb-16"
    >
      <div className="flex w-full max-w-xl flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-zinc-900 dark:text-zinc-50">
            Short links, no sign-up
          </h1>
          <p className="text-lg text-pretty text-zinc-600 dark:text-zinc-400">
            Paste a long link and get a short one you can share anywhere.
          </p>
        </div>
        {/* Client leaf: the working shorten flow, unchanged. */}
        <ShortenForm />
        <Link
          href="/dashboard"
          className="text-sm font-medium text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Your links and stats →
        </Link>
      </div>
    </section>
  );
}
