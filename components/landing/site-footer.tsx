import Link from "next/link";

// TODO(design): implement Paper "Landing v1" › 4 Footer. Only link to pages that exist.
export function SiteFooter() {
  return (
    <section id="footer" aria-label="Site footer" className="bg-zinc-50 px-6 py-10 font-sans dark:bg-black">
      <nav aria-label="Footer" className="mx-auto flex w-full max-w-xl justify-center gap-6 text-sm">
        <Link
          href="/report"
          className="text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Report a link
        </Link>
      </nav>
    </section>
  );
}
