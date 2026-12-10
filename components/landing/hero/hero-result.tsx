"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { shortUrl, useLinks, type Link } from "@/components/dashboard/queries";
import { copyText } from "@/components/shorten/copy";
import { blur, dur, ease, stagger } from "@/lib/motion";
import { DownArrow } from "./arrow";
import { LiveCount } from "./live-count";
import { fitSize, useShortHost } from "./use-short-host";

// Signature sequence (seconds from mount). Each beat hands off to the next:
// long URL lands → strike draws through it → it dims as the arrow draws down →
// the domain settles → the slug writes itself letter by letter → a light sweeps the
// short link → the actions and live count arrive.
const T = { url: 0, strike: 0.22, dim: 0.62, arrow: 0.62, domain: 0.92, slug: 1.08 } as const;
const SLUG_STEP = 0.045;
const slugEnd = (len: number) => T.slug + len * SLUG_STEP + 0.3;
/** Earliest moment the actions row is readable, so the copy tick draws where you can see it. */
const ACTIONS_VISIBLE_MS = 1900;
const COPIED_RESET_MS = 3000;
// --color-slate / --color-muted (app/globals.css): motion can't interpolate var() colours.
const SLATE = "#3a4a63";
const MUTED = "#8496b0";

/** Links we already tried to auto-copy, so a remount (HMR, back-nav) doesn't copy again. */
const autoCopied = new Set<string>();

type CopyState = "auto" | "idle" | "copied" | "failed";

/**
 * The hero after a shorten: the long URL struck through, an arrow, the short link big,
 * then plain-text actions and the live click count.
 */
export function HeroResult({
  link,
  focusOnMount,
}: {
  link: Link;
  focusOnMount: boolean;
}) {
  const reduce = useReducedMotion();
  const host = useShortHost();
  // The list query keeps click_count live (realtime feed); mounting it also lets the
  // feed find the new anonymous session.
  const { data: links } = useLinks();
  const current = links?.find((l) => l.id === link.id) ?? link;
  const url = shortUrl(current.code);
  const display = `${host}/`;
  const linkRef = useRef<HTMLAnchorElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const [copy, setCopy] = useState<CopyState>(() => (autoCopied.has(link.id) ? "idle" : "auto"));

  // Try to copy right away; only claim ✓ if the clipboard really took it.
  useEffect(() => {
    if (autoCopied.has(link.id)) return;
    autoCopied.add(link.id);
    const started = performance.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    void copyText(url).then((ok) => {
      const wait = Math.max(0, ACTIONS_VISIBLE_MS - (performance.now() - started));
      timer = setTimeout(() => setCopy(ok ? "copied" : "idle"), reduce ? 0 : wait);
    });
    return () => clearTimeout(timer);
  }, [link.id, url, reduce]);

  useEffect(() => {
    if (copy !== "copied" && copy !== "failed") return;
    const timer = setTimeout(() => setCopy("idle"), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copy]);

  useEffect(() => {
    // Focus the result block (no ring), so Tab lands on the short link next.
    if (focusOnMount) boxRef.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  async function onCopy() {
    const ok = await copyText(url);
    setCopy(ok ? "copied" : "failed");
    if (!ok && linkRef.current) {
      // Make the manual copy one keystroke away.
      window.getSelection()?.selectAllChildren(linkRef.current);
    }
  }

  const longUrl = current.url.replace(/^https?:\/\//, "");
  const fade = { duration: dur.xs };

  return (
    <motion.div
      ref={boxRef}
      tabIndex={-1}
      className="flex w-full flex-col items-center outline-none [grid-area:stack]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: dur.s, ease: ease.in } }}
    >
      <p className="sr-only" aria-live="polite">
        {`Short link ready: ${display}${current.code}.`}
        {copy === "copied" ? " Copied to clipboard." : ""}
        {copy === "failed" ? " Couldn't copy. The link is selected; copy it yourself." : ""}
      </p>

      {/* The long URL, struck through left → right, then dimmed. */}
      <motion.p
        className="relative max-w-[min(100%,560px)] truncate font-sans text-[15px] leading-[22px] sm:text-[17px]"
        title={current.url}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: blur.from, color: SLATE }}
        animate={{ opacity: 1, y: 0, filter: blur.to, color: MUTED, scale: reduce ? 1 : 0.97 }}
        transition={
          reduce
            ? fade
            : {
                default: { duration: dur.m, ease: ease.out, delay: T.url },
                color: { duration: dur.m, ease: ease.inOut, delay: T.dim },
                scale: { duration: dur.m, ease: ease.inOut, delay: T.dim },
              }
        }
      >
        <span className="sr-only">Long link: </span>
        {longUrl}
        <motion.span
          aria-hidden
          className="absolute inset-x-0 top-1/2 h-px origin-left bg-current"
          initial={reduce ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.45, ease: ease.inOut, delay: T.strike }}
        />
      </motion.p>

      <div className="mt-[22px] mb-[22px]">
        <DownArrow draw delay={T.arrow} />
      </div>

      <a
        ref={linkRef}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative rounded-sm font-display leading-[1.11] font-light tracking-[-0.03em] whitespace-nowrap text-navy decoration-1 underline-offset-[6px] transition-[text-decoration-color] duration-[120ms] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
        style={{ fontSize: fitSize(display.length + current.code.length, 72, 0.44) }}
      >
        <span className="sr-only">{`${display}${current.code}`}</span>
        <motion.span
          aria-hidden
          className="inline-block"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: blur.from }}
          animate={{ opacity: 1, y: 0, filter: blur.to }}
          transition={reduce ? fade : { duration: dur.m, ease: ease.out, delay: T.domain }}
        >
          {display}
        </motion.span>
        <span aria-hidden className="font-normal italic">
          {current.code.split("").map((ch, i) => (
            <motion.span
              key={`${current.code}-${i}`}
              className="inline-block"
              initial={
                reduce ? { opacity: 0 } : { opacity: 0, y: "0.28em", rotate: 6, filter: "blur(8px)" }
              }
              animate={{ opacity: 1, y: 0, rotate: 0, filter: "blur(0px)" }}
              transition={
                reduce
                  ? fade
                  : { duration: 0.42, ease: ease.out, delay: T.slug + i * SLUG_STEP }
              }
            >
              {ch}
            </motion.span>
          ))}
        </span>
        {/* One soft light sweep once the slug has written itself. */}
        {!reduce && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 -left-1/4 w-1/4 bg-linear-to-r from-white/0 via-white/70 to-white/0 mix-blend-soft-light"
            initial={{ x: "0%", opacity: 0 }}
            animate={{ x: "520%", opacity: [0, 1, 1, 0] }}
            transition={{ duration: 0.9, ease: ease.inOut, delay: slugEnd(current.code.length) - 0.1 }}
          />
        )}
      </a>

      <motion.div
        className="mt-[22px] flex flex-wrap items-center justify-center gap-x-7 gap-y-2 pt-1.5 font-sans text-base leading-5"
        initial="hidden"
        animate="show"
        variants={{
          hidden: {},
          show: {
            transition: reduce
              ? {}
              : {
                  staggerChildren: stagger.text * 1.5,
                  delayChildren: slugEnd(current.code.length) + 0.05,
                },
          },
        }}
      >
        <Item reduce={reduce}>
          <CopyButton state={copy} onCopy={onCopy} />
        </Item>
        {/* TODO(second pass): "QR code" — inline popover with a client-side SVG QR of `url`. */}
        {/* TODO(second pass): "Share" — navigator.share({ url }), falling back to onCopy. */}
        {/* TODO(second pass): "Rename" — only while current.click_count === 0; inline edit
            of the code via renameLink(id, code), show taken / invalid with suggestions. */}
        <Item reduce={reduce}>
          <LiveCount count={current.click_count} />
        </Item>
      </motion.div>
    </motion.div>
  );
}

function Item({ children, reduce }: { children: React.ReactNode; reduce: boolean | null }) {
  return (
    <motion.span
      className="inline-flex"
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(4px)" },
        show: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: reduce ? { duration: dur.xs } : { duration: dur.m, ease: ease.out },
        },
      }}
    >
      {children}
    </motion.span>
  );
}

const LABELS: Record<CopyState, string> = {
  auto: "Copy",
  idle: "Copy",
  copied: "Copied",
  failed: "Couldn't copy",
};

function CopyButton({ state, onCopy }: { state: CopyState; onCopy: () => void }) {
  const reduce = useReducedMotion();
  const copied = state === "copied";
  return (
    <motion.button
      type="button"
      onClick={onCopy}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      className="grid rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
      aria-label={copied ? "Copied. Copy short link again" : "Copy short link"}
    >
      {/* Reserve the widest label so the row never shifts. */}
      <span aria-hidden className="invisible [grid-area:1/1]">
        Couldn&apos;t copy ✓
      </span>
      <span
        aria-hidden
        className={
          "inline-flex items-center gap-1 [grid-area:1/1] " +
          (copied
            ? "font-semibold text-navy"
            : "text-slate underline decoration-1 underline-offset-4 transition-[text-underline-offset] duration-[120ms] hover:underline-offset-[6px]") +
          (state === "auto" ? " opacity-0" : "")
        }
      >
        {LABELS[state]}
        {copied && (
          <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden>
            <motion.path
              d="M2 7l3 3 6-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: dur.s, ease: ease.out }}
            />
          </svg>
        )}
      </span>
    </motion.button>
  );
}
