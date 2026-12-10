"use client";

import { useActionState } from "react";
import NextLink from "next/link";
import { CircleCheck, Loader2 } from "lucide-react";
import { cardClass, primaryButtonClass } from "@/components/dashboard/ui";
import { cn } from "@/lib/utils";
import { reportLink, type ReportState } from "./actions";
import { DETAILS_MAX_LENGTH, REPORT_REASONS } from "./reasons";

const initialState: ReportState = { status: "idle" };

const inputClass =
  "w-full rounded-xl border bg-white px-3 py-2 text-base text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 dark:bg-zinc-900 dark:text-zinc-50";

const labelClass = "text-sm font-medium text-zinc-800 dark:text-zinc-200";

export function ReportForm({ defaultCode }: { defaultCode: string }) {
  const [state, formAction, pending] = useActionState(reportLink, initialState);

  if (state.status === "success") {
    return (
      <div
        role="status"
        className={cn(cardClass, "flex flex-col items-center gap-3 px-6 py-10 text-center")}
      >
        <CircleCheck className="size-6 text-emerald-600" aria-hidden />
        <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Thanks — we&apos;ll take a look.
        </p>
        <NextLink href="/" className={cn(primaryButtonClass, "mt-2")}>
          Back to home
        </NextLink>
      </div>
    );
  }

  const error = state.status === "error" ? state : null;
  const fieldError = (field: "code" | "reason" | "details") =>
    error?.field === field ? error.message : null;
  const border = (field: "code" | "reason" | "details") =>
    fieldError(field)
      ? "border-red-300 dark:border-red-900"
      : "border-zinc-200 dark:border-zinc-800";

  return (
    <form action={formAction} noValidate className={cn(cardClass, "flex flex-col gap-5 p-6")}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="report-code" className={labelClass}>
          Short link
        </label>
        <input
          id="report-code"
          name="code"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="snip.to/abc1234"
          defaultValue={error?.code ?? defaultCode}
          aria-invalid={!!fieldError("code")}
          aria-describedby={fieldError("code") ? "report-code-error" : undefined}
          className={cn(inputClass, border("code"))}
        />
        <FieldError id="report-code-error" message={fieldError("code")} />
      </div>

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={fieldError("reason") ? "report-reason-error" : undefined}
      >
        <legend className={cn(labelClass, "mb-1.5")}>What&apos;s wrong with it?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(REPORT_REASONS).map(([value, label]) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm text-zinc-800 transition-colors has-checked:border-zinc-900 has-focus-visible:border-zinc-400 dark:bg-zinc-900 dark:text-zinc-200 dark:has-checked:border-zinc-200",
                border("reason"),
              )}
            >
              <input
                type="radio"
                name="reason"
                value={value}
                required
                defaultChecked={error?.reason === value}
                className="accent-zinc-900 dark:accent-zinc-100"
              />
              {label}
            </label>
          ))}
        </div>
        <FieldError id="report-reason-error" message={fieldError("reason")} />
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="report-details" className={labelClass}>
          Details <span className="font-normal text-zinc-500">(optional for all but Other)</span>
        </label>
        <textarea
          id="report-details"
          name="details"
          rows={4}
          maxLength={DETAILS_MAX_LENGTH}
          placeholder="Where did you see it, and what does it do?"
          defaultValue={error?.details ?? ""}
          aria-invalid={!!fieldError("details")}
          aria-describedby={
            fieldError("details") ? "report-details-error report-details-hint" : "report-details-hint"
          }
          className={cn(inputClass, "resize-y", border("details"))}
        />
        <p id="report-details-hint" className="text-xs text-zinc-500">
          Up to {DETAILS_MAX_LENGTH} characters.
        </p>
        <FieldError id="report-details-error" message={fieldError("details")} />
      </div>

      {/* Errors that aren't about one field (rate limit, server trouble). */}
      <div role="alert" className="min-h-5 text-sm text-red-600 dark:text-red-400">
        {error && !error.field && error.message}
      </div>

      <button type="submit" disabled={pending} className={cn(primaryButtonClass, "self-start")}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Send report
      </button>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-red-600 dark:text-red-400">
      {message}
    </p>
  );
}
