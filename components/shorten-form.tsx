"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowRight, Check, Copy, Link2, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { shortUrl as toShortUrl, type Link } from "@/components/dashboard/queries";
import { copyText } from "@/components/shorten/copy";
import { useShorten } from "@/components/shorten/use-shorten";
import { EXPIRY_OPTIONS, type ExpiryOption } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};
/** The site's host on the client, "" during server render. */
function useHost(): string {
  return useSyncExternalStore(noopSubscribe, () => window.location.host, () => "");
}

/**
 * Shorten form. Several can live on one page (pass a distinct `source`): they share one
 * result through useShorten, and each shows only its own errors.
 */
export function ShortenForm({
  source = "hero",
  showResult = true,
}: {
  source?: string;
  showResult?: boolean;
}) {
  const { shorten, own, lastLink } = useShorten();
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [expiresIn, setExpiresIn] = useState<ExpiryOption>("never");
  const host = useHost();
  const pending = own.isPending;
  const urlId = `url-${source}`;
  const errorId = `form-error-${source}`;

  const error = own.data && !own.data.ok ? own.data : null;

  async function submit(nextAlias: string = alias) {
    const result = await shorten({ url, alias: nextAlias, expiresIn, source }).catch(() => null);
    if (result?.ok) {
      setUrl("");
      setAlias("");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) void submit();
  }

  function applySuggestion(suggestion: string) {
    setAlias(suggestion);
    void submit(suggestion);
  }

  return (
    <div className="w-full">
      <form onSubmit={onSubmit} className="w-full" noValidate>
        <label htmlFor={urlId} className="sr-only">
          Link to shorten
        </label>
        <div
          className={cn(
            "flex items-center gap-2 rounded-2xl border bg-white p-2 pl-4 shadow-sm transition-colors",
            "focus-within:border-zinc-400 dark:bg-zinc-900",
            error?.field === "url"
              ? "border-red-300 dark:border-red-900"
              : "border-zinc-200 dark:border-zinc-800",
          )}
        >
          <Link2 className="size-5 shrink-0 text-zinc-400" aria-hidden />
          <input
            id={urlId}
            name="url"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoFocus
            placeholder="Paste a long link"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-invalid={error?.field === "url"}
            aria-describedby={errorId}
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-50"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-[background-color,transform] hover:bg-zinc-800 active:scale-[0.97] disabled:opacity-70 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowRight className="size-4" aria-hidden />
            )}
            Shorten
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-sm">
          <label
            className={cn(
              "flex min-w-0 flex-1 items-center rounded-xl border bg-white px-3 py-2 transition-colors focus-within:border-zinc-400 dark:bg-zinc-900",
              error?.field === "alias"
                ? "border-red-300 dark:border-red-900"
                : "border-zinc-200 dark:border-zinc-800",
            )}
          >
            <span className="shrink-0 text-zinc-400 tabular-nums">{host ? `${host}/` : "/"}</span>
            <input
              name="alias"
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={32}
              placeholder="custom-name (optional)"
              value={alias}
              onChange={(event) => setAlias(event.target.value)}
              aria-label="Custom name (optional)"
              aria-invalid={error?.field === "alias"}
              aria-describedby={errorId}
              className="min-w-0 flex-1 bg-transparent text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-50"
            />
          </label>
          <select
            name="expiresIn"
            value={expiresIn}
            onChange={(event) => setExpiresIn(event.target.value as ExpiryOption)}
            aria-label="Expiry"
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-zinc-700 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {Object.entries(EXPIRY_OPTIONS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div id={errorId} role="alert" className="mt-2 min-h-5 pl-1 text-sm">
          {error && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-red-600 dark:text-red-400">{error.message}</span>
              {error.suggestions && error.suggestions.length > 0 && (
                <>
                  <span className="text-zinc-500">Free:</span>
                  {error.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => applySuggestion(suggestion)}
                      className="rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-zinc-800 transition-[background-color,transform] hover:bg-zinc-50 active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      {suggestion}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </form>

      <AnimatePresence mode="wait">
        {showResult && lastLink && (
          <motion.div
            key={lastLink.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <ResultCard link={lastLink} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const expiryFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function ResultCard({ link }: { link: Pick<Link, "code" | "url" | "expires_at"> }) {
  const [copied, setCopied] = useState(false);
  const shortUrl = toShortUrl(link.code);
  const { url, expires_at: expiresAt } = link;

  async function copy() {
    if (await copyText(shortUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      setCopied(false);
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="min-w-0 flex-1">
        <a
          href={shortUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate font-mono text-base font-medium text-zinc-900 hover:underline dark:text-zinc-50"
        >
          {shortUrl.replace(/^https?:\/\//, "")}
        </a>
        <p className="truncate text-sm text-zinc-500" title={url}>
          {url}
        </p>
        {expiresAt && (
          <p className="text-xs text-zinc-500 tabular-nums">
            Expires {expiryFormat.format(new Date(expiresAt))}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy short link"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition-[background-color,transform] hover:bg-zinc-50 active:scale-[0.97] dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        {copied ? (
          <Check className="size-4 text-emerald-600" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
