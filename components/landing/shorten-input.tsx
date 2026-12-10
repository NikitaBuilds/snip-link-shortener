"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useReducedMotion } from "motion/react";
import { TypedMirror } from "@/components/landing/typed-mirror";
import type { Link } from "@/components/dashboard/queries";
import { useShorten } from "@/components/shorten/use-shorten";
import { destinationUrl } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** What the input holds right now, for a parent that previews it (the hero's slug roll). */
export type ShortenDraft = {
  focused: boolean;
  hasText: boolean;
  /** The text parses as a link we would accept. */
  valid: boolean;
  pending: boolean;
};

export const EMPTY_DRAFT: ShortenDraft = {
  focused: false,
  hasText: false,
  valid: false,
  pending: false,
};

type ShortenInputProps = {
  /** Which input on the page sent the shorten (stored on the shared ["shorten"] mutation). */
  source: "hero" | "footer";
  /** "hero": 30px Inter, 3px bar. "compact": the smaller footer variant. */
  size?: "hero" | "compact";
  /** Called with the new link after a successful shorten. */
  onShortened?: (link: Link) => void;
  autoFocus?: boolean;
  /** Optional: follow focus/text/pending, e.g. to pause the hero's slug roll. */
  onDraftChange?: (draft: ShortenDraft) => void;
  className?: string;
};

/**
 * The bare shorten input: a centred, borderless URL field whose letters animate in as you type. Enter shortens through
 * the shared useShorten() flow. Errors are plain text in an aria-live line under the field.
 */
export function ShortenInput({
  source,
  size = "hero",
  onShortened,
  autoFocus,
  onDraftChange,
  className,
}: ShortenInputProps) {
  const { shorten, own } = useShorten();
  const id = useId();
  const inputId = `${id}-url`;
  const statusId = `${id}-status`;
  const hintId = `${id}-hint`;

  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  // Long links scroll inside the input; the mirror follows.
  function syncScroll() {
    setScrollLeft(inputRef.current?.scrollLeft ?? 0);
  }
  useEffect(() => {
    syncScroll();
  }, [value]);

  const pending = own.isPending;
  const hasText = value.trim().length > 0;
  const valid = destinationUrl.safeParse(value).success;

  // TODO(second pass): suggestName. When `valid` settles for ~400ms, call suggestName(url),
  // expose the code on the draft (the hero shows it where the slug roll was) and send it
  // as `alias` on Enter (retry without alias on alias_taken).

  useEffect(() => {
    onDraftChange?.({ focused, hasText, valid, pending });
  }, [onDraftChange, focused, hasText, valid, pending]);

  const serverError = own.data && !own.data.ok ? own.data.message : null;
  const networkError = own.isError ? "Couldn't reach the server. Try again." : null;
  const error = localError ?? serverError ?? networkError;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const check = destinationUrl.safeParse(value);
    if (!check.success) {
      own.reset();
      setLocalError(check.error.issues[0]?.message ?? "That link doesn't look right.");
      return;
    }
    setLocalError(null);
    const result = await shorten({ url: value, expiresIn: "never", source }).catch(() => null);
    if (result?.ok) {
      // The hero swaps to its result (and remounts a fresh input later), so it keeps its
      // text for the hand-off; the footer stays on screen and clears.
      if (size !== "hero") setValue("");
      onShortened?.(result.link);
    }
  }

  const hero = size === "hero";
  const textSize = hero
    ? "text-[20px] leading-[30px] tracking-[-0.01em] sm:text-[30px] sm:leading-[42px]"
    : "text-lg leading-7";
  const status = pending ? "Shortening…" : (error ?? "");

  return (
    <form
      onSubmit={submit}
      noValidate
      className={cn("flex flex-col", hero ? "items-center" : "items-start", className)}
    >
      <label htmlFor={inputId} className="sr-only">
        Long link to shorten
      </label>
      {/* The real <input> keeps the caret and editing; its glyphs are transparent and an
          aria-hidden mirror draws them, one animated span per letter. */}
      <div
        className={cn(
          "relative",
          hero ? "w-[min(36rem,88vw)]" : "w-[min(22rem,70vw)]",
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          name="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          autoFocus={autoFocus}
          placeholder="Paste a long link and press enter"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (localError) setLocalError(null);
            if (own.data || own.isError) own.reset();
          }}
          onScroll={syncScroll}
          onSelect={syncScroll}
          onKeyUp={syncScroll}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${statusId} ${hintId}`}
          aria-busy={pending || undefined}
          className={cn(
            "block w-full bg-transparent text-center font-sans text-transparent caret-navy outline-none [font-kerning:none] placeholder:text-transparent",
            textSize,
          )}
        />
        <TypedMirror
          value={value}
          placeholder="Paste a long link and press enter"
          scrollLeft={scrollLeft}
          pending={pending}
          reduce={reduce}
          className={textSize}
        />
      </div>
      <span id={hintId} className="sr-only">
        Press Enter to shorten.
      </span>
      <p
        id={statusId}
        aria-live="polite"
        className={cn(
          "font-sans text-sm leading-[18px]",
          hero ? "min-h-[22px] pt-1 text-center" : "min-h-6 pt-1.5",
          error ? "text-red-700" : "text-slate",
        )}
      >
        {status}
      </p>
    </form>
  );
}
