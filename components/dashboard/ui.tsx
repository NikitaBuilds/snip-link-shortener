"use client";

import { useState } from "react";
import NextLink from "next/link";
import { Check, Copy, RotateCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const cardClass =
  "rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

export const secondaryButtonClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition-[background-color,transform] hover:bg-zinc-50 active:scale-[0.97] disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800";

export const primaryButtonClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] hover:bg-zinc-800 active:scale-[0.97] disabled:opacity-70 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200";

export const iconButtonClass =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-[background-color,color,transform] hover:bg-zinc-100 hover:text-zinc-900 active:scale-[0.95] disabled:opacity-60 dark:hover:bg-zinc-800 dark:hover:text-zinc-50";

export function CopyButton({ value, compact }: { value: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  }

  const icon = copied ? (
    <Check className="size-4 text-emerald-600" aria-hidden />
  ) : (
    <Copy className="size-4" aria-hidden />
  );

  if (compact) {
    return (
      <button
        type="button"
        onClick={copy}
        aria-label="Copy short link"
        title="Copy short link"
        className={iconButtonClass}
      >
        {icon}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label="Copy short link"
      className={secondaryButtonClass}
    >
      {icon}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className={cn(cardClass, "flex flex-col items-center gap-3 px-6 py-12 text-center")}>
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
      <p className="max-w-sm text-sm text-pretty text-zinc-500">{body}</p>
      <NextLink href="/" className={cn(primaryButtonClass, "mt-2")}>
        Shorten a link
      </NextLink>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cn(cardClass, "flex flex-col items-center gap-3 px-6 py-12 text-center")}
    >
      <TriangleAlert className="size-6 text-red-500" aria-hidden />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>
      <button type="button" onClick={onRetry} disabled={retrying} className={secondaryButtonClass}>
        <RotateCw className={cn("size-4", retrying && "animate-spin")} aria-hidden />
        Try again
      </button>
    </div>
  );
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
