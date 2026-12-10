"use client";

import { useRef, useState } from "react";
import NextLink from "next/link";
import { CalendarClock, ChartColumn, Loader2, Pencil, Trash2 } from "lucide-react";
import { destinationUrl } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import {
  isExpired,
  shortUrl,
  useDeleteLink,
  useUpdateLink,
  type Link,
} from "./queries";
import {
  CopyButton,
  formatDate,
  iconButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./ui";

type Mode = "view" | "edit" | "expiry" | "confirm-delete";

export function LinkRow({ link }: { link: Link }) {
  const [mode, setMode] = useState<Mode>("view");
  const update = useUpdateLink();
  const remove = useDeleteLink();
  const url = shortUrl(link.code);
  const expired = isExpired(link);

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "truncate font-mono text-base font-medium hover:underline",
                link.is_active && !expired
                  ? "text-zinc-900 dark:text-zinc-50"
                  : "text-zinc-400 line-through dark:text-zinc-500",
              )}
            >
              {url.replace(/^https?:\/\//, "")}
            </a>
            {expired && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Expired
              </span>
            )}
          </div>
          {mode !== "edit" && (
            <p className="truncate text-sm text-zinc-500" title={link.url}>
              {link.url}
            </p>
          )}
        </div>

        <CopyButton value={url} compact />
        <ActiveToggle
          checked={link.is_active}
          onChange={(is_active) => update.mutate({ id: link.id, patch: { is_active } })}
        />
      </div>

      {mode === "edit" && (
        <EditDestination
          link={link}
          saving={update.isPending}
          onCancel={() => setMode("view")}
          onSave={(newUrl) =>
            update.mutate(
              { id: link.id, patch: { url: newUrl } },
              { onSuccess: () => setMode("view") },
            )
          }
        />
      )}

      {mode === "expiry" && (
        <EditExpiry
          link={link}
          saving={update.isPending}
          onCancel={() => setMode("view")}
          onSave={(expires_at) =>
            update.mutate(
              { id: link.id, patch: { expires_at } },
              { onSuccess: () => setMode("view") },
            )
          }
        />
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-500">
        <span className="tabular-nums">
          {link.click_count.toLocaleString()} {link.click_count === 1 ? "click" : "clicks"}
        </span>
        <span>Created {formatDate(link.created_at)}</span>
        {link.expires_at && !expired && (
          <span title={new Date(link.expires_at).toLocaleString()}>
            Expires {formatDate(link.expires_at)}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          {mode === "confirm-delete" ? (
            <div className="flex items-center gap-2" role="group" aria-label="Confirm delete">
              <span className="text-zinc-700 dark:text-zinc-300">Delete this link?</span>
              <button
                type="button"
                onClick={() => setMode("view")}
                className={cn(secondaryButtonClass, "py-1.5")}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(link.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-[background-color,transform] hover:bg-red-700 active:scale-[0.97] disabled:opacity-70"
              >
                {remove.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Delete
              </button>
            </div>
          ) : (
            <>
              <NextLink
                href={`/dashboard/${link.id}`}
                className={iconButtonClass}
                aria-label="View stats"
                title="View stats"
              >
                <ChartColumn className="size-4" aria-hidden />
              </NextLink>
              <button
                type="button"
                onClick={() => setMode("edit")}
                disabled={mode === "edit"}
                className={iconButtonClass}
                aria-label="Edit destination"
                title="Edit destination"
              >
                <Pencil className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setMode("expiry")}
                disabled={mode === "expiry"}
                className={iconButtonClass}
                aria-label="Set expiry"
                title="Set expiry"
              >
                <CalendarClock className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setMode("confirm-delete")}
                className={cn(iconButtonClass, "hover:text-red-600 dark:hover:text-red-400")}
                aria-label="Delete link"
                title="Delete link"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

function ActiveToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={checked ? "Active: click to pause" : "Paused: click to activate"}
      title={checked ? "Active" : "Paused"}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400",
        checked ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700",
      )}
    >
      <span
        className={cn(
          "inline-block size-5 rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function EditDestination({
  link,
  saving,
  onSave,
  onCancel,
}: {
  link: Link;
  saving: boolean;
  onSave: (url: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(link.url);
  const [error, setError] = useState<string | null>(null);
  const errorId = `edit-error-${link.id}`;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = destinationUrl.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "That link doesn't look right.");
      return;
    }
    if (new URL(parsed.data).host === window.location.host) {
      setError("That link already points here.");
      return;
    }
    setError(null);
    if (parsed.data === link.url) {
      onCancel();
      return;
    }
    onSave(parsed.data);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <label htmlFor={`edit-${link.id}`} className="sr-only">
        Destination link
      </label>
      <div className="flex items-center gap-2">
        <input
          id={`edit-${link.id}`}
          type="text"
          inputMode="url"
          autoComplete="off"
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onCancel()}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:text-zinc-50",
            error
              ? "border-red-300 dark:border-red-900"
              : "border-zinc-200 dark:border-zinc-700",
          )}
        />
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="pl-1 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

const PRESETS = [
  { label: "1 day", days: 1 },
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
] as const;

/** Date -> the "YYYY-MM-DDTHH:mm" local-time string a datetime-local input uses. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function EditExpiry({
  link,
  saving,
  onSave,
  onCancel,
}: {
  link: Link;
  saving: boolean;
  onSave: (expiresAt: string | null) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(() =>
    link.expires_at ? toLocalInput(new Date(link.expires_at)) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = `expiry-${link.id}`;
  const errorId = `expiry-error-${link.id}`;

  function pick(next: string) {
    // React skips the DOM write when the value is already "", which leaves a half-typed date.
    if (inputRef.current) inputRef.current.value = next;
    setValue(next);
    setError(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    // A half-typed datetime-local reports "" as its value; don't treat that as "Never".
    if (inputRef.current?.validity.badInput) {
      setError("Enter a full date and time.");
      return;
    }
    let expiresAt: string | null = null;
    if (value) {
      // No offset in the string, so the Date constructor reads it as local time.
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        setError("Enter a full date and time.");
        return;
      }
      if (date <= new Date()) {
        setError("Pick a time in the future.");
        return;
      }
      expiresAt = date.toISOString();
    }
    setError(null);
    const unchanged =
      expiresAt === null
        ? link.expires_at === null
        : link.expires_at !== null &&
          toLocalInput(new Date(link.expires_at)) === value;
    if (unchanged) {
      onCancel();
      return;
    }
    onSave(expiresAt);
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="text-sm text-zinc-700 dark:text-zinc-300">
          Expires
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="datetime-local"
          autoFocus
          value={value}
          onChange={(event) => pick(event.target.value)}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:text-zinc-50 dark:[color-scheme:dark]",
            error
              ? "border-red-300 dark:border-red-900"
              : "border-zinc-200 dark:border-zinc-700",
          )}
        />
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick expiry">
        {PRESETS.map((preset) => (
          <button
            key={preset.days}
            type="button"
            onClick={() => pick(toLocalInput(daysFromNow(preset.days)))}
            className={cn(secondaryButtonClass, "px-2.5 py-1 text-xs")}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => pick("")}
          className={cn(secondaryButtonClass, "px-2.5 py-1 text-xs")}
        >
          Never
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="pl-1 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
