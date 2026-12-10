"use client";

import { useState } from "react";
import NextLink from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EMPTY_DRAFT, ShortenInput, type ShortenDraft } from "@/components/landing/shorten-input";
import { useShorten } from "@/components/shorten/use-shorten";
import { dur, ease } from "@/lib/motion";
import { DownArrow } from "./arrow";
import { HeroResult } from "./hero-result";
import { LONGEST_EXAMPLE, SlugRoll } from "./slug-roll";
import { fitSize, useShortHost } from "./use-short-host";

/**
 * The hero's working area: the empty state (input + slug roll) and the result share one
 * grid cell with reserved height, so swapping them never moves the page. The result shows
 * useShorten().lastLink, so a shorten from the footer lands here too.
 */
export function HeroStage() {
  const { lastLink, clear } = useShorten();
  // Set by "Shorten another": refocus the input instead of replaying the page-load intro.
  const [returning, setReturning] = useState(false);
  const [focusResultId, setFocusResultId] = useState<string | null>(null);

  function shortenAnother() {
    clear();
    setFocusResultId(null);
    setReturning(true);
  }

  return (
    <>
      <div className="mt-10 grid min-h-[236px] w-full justify-items-center [grid-template-areas:'stack'] sm:mt-14 sm:min-h-[248px]">
        <AnimatePresence initial={false}>
          {lastLink ? (
            <HeroResult
              key={lastLink.id}
              link={lastLink}
              focusOnMount={focusResultId === lastLink.id}
            />
          ) : (
            <HeroEmpty
              key="empty"
              returning={returning}
              onShortened={(link) => setFocusResultId(link.id)}
            />
          )}
        </AnimatePresence>
      </div>
      <HeroFoot hasResult={Boolean(lastLink)} onShortenAnother={shortenAnother} />
    </>
  );
}

function HeroEmpty({
  returning,
  onShortened,
}: {
  returning: boolean;
  onShortened: (link: { id: string }) => void;
}) {
  const reduce = useReducedMotion();
  const host = useShortHost();
  const [draft, setDraft] = useState<ShortenDraft>(EMPTY_DRAFT);
  const prefix = `${host}/`;

  return (
    <motion.div
      className="flex w-full flex-col items-center [grid-area:stack]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // Out fast: the result takes over the same spots (the typed link shrinks in place).
      exit={{ opacity: 0, transition: { duration: 0.14, ease: ease.in } }}
      transition={
        reduce
          ? { duration: dur.xs }
          : { duration: dur.m, ease: ease.out, delay: returning ? 0.1 : 0.4 }
      }
    >
      <ShortenInput
        source="hero"
        size="hero"
        autoFocus={returning}
        onShortened={onShortened}
        onDraftChange={setDraft}
      />
      <DownArrow />
      {/* Preview of what a link becomes. The slugs are examples, styled as placeholders. */}
      <div
        aria-hidden
        className="mt-[22px] flex items-center font-display text-navy"
        style={{ fontSize: fitSize(prefix.length + LONGEST_EXAMPLE.length, 60) }}
      >
        <span className="leading-[1.2] font-light tracking-[-0.03em]">{prefix}</span>
        {/* TODO(second pass): suggestName. When the draft has a suggested code, blur it in
            here in place of the roll (same centre slot, 60px italic). */}
        <SlugRoll paused={draft.focused || draft.hasText || draft.pending} />
      </div>
    </motion.div>
  );
}

const footLink =
  "rounded-sm transition-opacity duration-[120ms] hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy";

function HeroFoot({
  hasResult,
  onShortenAnother,
}: {
  hasResult: boolean;
  onShortenAnother: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-auto grid w-full justify-items-center pt-12 pb-8 [grid-template-areas:'stack'] sm:pb-11">
      <AnimatePresence initial={false}>
        <motion.p
          key={hasResult ? "result" : "empty"}
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 font-sans text-[15px] leading-[18px] text-slate [grid-area:stack] sm:gap-x-9"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: dur.xs } }}
          transition={{ duration: reduce ? dur.xs : dur.m, delay: hasResult || reduce ? 0 : 0.7 }}
        >
          {hasResult ? (
            <>
              <button type="button" onClick={onShortenAnother} className={`${footLink}`}>
                Shorten another
              </button>
              <Dot />
              <span>Saved in this browser</span>
              <Dot />
              <NextLink href="/dashboard" className={`${footLink} font-semibold text-navy`}>
                See your links
              </NextLink>
            </>
          ) : (
            <>
              <span>Free</span>
              <Dot />
              <span>No account needed</span>
              <Dot />
              <span>Every real click counted</span>
            </>
          )}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

function Dot() {
  return (
    <span aria-hidden className="text-muted">
      ·
    </span>
  );
}
