"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion, type Transition } from "motion/react";
import { shortUrl, useLinks, type Link } from "@/components/dashboard/queries";
import { copyText } from "@/components/shorten/copy";
import { dur, ease } from "@/lib/motion";
import { DownArrow } from "./arrow";
import { LiveCount } from "./live-count";
import { LONGEST_EXAMPLE } from "./slug-roll";
import { fitSize, useShortHost } from "./use-short-host";

/*
 * The reveal is one continuous gesture, laid out on the empty state's exact grid so
 * nothing jumps:
 *   0.00  The link you typed shrinks in place into the small grey line (it never vanishes).
 *   0.22  A strike cuts through it: the snip.
 *   0.48  The arrow nudges down, handing off.
 *   0.60  The real slug rises letter by letter out of a mask, with a slight spring,
 *         right where the example slug sat. "snip.to/" never moves.
 *   +0.3  The row re-centres on the real slug; the actions rise in after it.
 */
const T = { strike: 0.22, nudge: 0.48, slug: 0.6 } as const;
const LETTER = 0.028;
const slugDone = (len: number) => T.slug + len * LETTER + 0.32;
const COPIED_RESET_MS = 3000;

// Tokens as hex: motion can't interpolate var() colours.
const NAVY = "#0f2440";
const MUTED = "#8496b0";

const letterSpring: Transition = { type: "spring", stiffness: 520, damping: 30, mass: 0.9 };
const morphSpring: Transition = { type: "spring", stiffness: 260, damping: 32, mass: 1 };

/** Links we already tried to auto-copy, so a remount (HMR, back-nav) doesn't copy again. */
const autoCopied = new Set<string>();

type CopyState = "auto" | "idle" | "copied" | "failed";

export function HeroResult({ link, focusOnMount }: { link: Link; focusOnMount: boolean }) {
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

  const code = current.code;
  const done = slugDone(code.length);
  // Hold the example slug's width until the real slug has landed, then re-centre.
  const [reserve, setReserve] = useState(!reduce);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setReserve(false), done * 1000);
    return () => clearTimeout(t);
  }, [done, reduce]);

  const [copy, setCopy] = useState<CopyState>(() => (autoCopied.has(link.id) ? "idle" : "auto"));

  // Try to copy right away; only claim ✓ if the clipboard really took it, and only once
  // the actions row is visible so the tick draws where you can see it.
  useEffect(() => {
    if (autoCopied.has(link.id)) return;
    autoCopied.add(link.id);
    const started = performance.now();
    const visibleAt = (done + 0.25) * 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void copyText(url).then((ok) => {
      const wait = Math.max(0, visibleAt - (performance.now() - started));
      timer = setTimeout(() => setCopy(ok ? "copied" : "idle"), reduce ? 0 : wait);
    });
    return () => clearTimeout(timer);
  }, [link.id, url, reduce, done]);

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
    if (!ok && linkRef.current) window.getSelection()?.selectAllChildren(linkRef.current);
  }

  // Shown exactly as typed (stored form), so the hand-off from the input reads as one line.
  const longUrl = current.url;
  const fade = { duration: dur.xs };

  // The hand-off: while the empty state is still fading out, measure where the typed text
  // sits and start the URL line there, at the input's type size, then spring it home.
  const urlRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = urlRef.current;
    if (!el || reduce) return;
    const input = document.querySelector<HTMLInputElement>("#hero input[type=url]");
    if (!input || !input.value) return;
    const from = input.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    const scale = parseFloat(getComputedStyle(input).fontSize) / parseFloat(getComputedStyle(el).fontSize);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
    el.style.color = NAVY;
    const controls = animate(
      el,
      { x: [dx, 0], y: [dy, 0], scale: [scale, 1], color: [NAVY, MUTED] },
      { ...morphSpring, color: { duration: 0.5, ease: ease.inOut, delay: T.strike } },
    );
    return () => controls.stop();
  }, [reduce]);

  return (
    <motion.div
      ref={boxRef}
      tabIndex={-1}
      className="flex w-full flex-col items-center outline-none [grid-area:stack]"
      exit={{ opacity: 0, y: -6, filter: "blur(6px)", transition: { duration: dur.s, ease: ease.in } }}
    >
      <p className="sr-only" aria-live="polite">
        {`Short link ready: ${display}${code}.`}
        {copy === "copied" ? " Copied to clipboard." : ""}
        {copy === "failed" ? " Couldn't copy. The link is selected; copy it yourself." : ""}
      </p>

      {/* Same height as the input block above the arrow in the empty state. */}
      <div className="flex h-[56px] w-full justify-center sm:h-[68px]">
        <motion.p
          ref={urlRef}
          className="relative max-w-[min(100%,560px)] origin-center truncate font-sans text-[15px] leading-[22px] text-muted sm:text-[17px]"
          title={current.url}
          initial={reduce ? { opacity: 0 } : false}
          animate={reduce ? { opacity: 1 } : undefined}
          transition={fade}
        >
          <span className="sr-only">Long link: </span>
          {longUrl}
          <motion.span
            aria-hidden
            className="absolute inset-x-0 top-1/2 h-px origin-left bg-current"
            initial={reduce ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.32, ease: ease.inOut, delay: T.strike }}
          />
        </motion.p>
      </div>

      <motion.div
        initial={false}
        animate={reduce ? undefined : { y: [0, 7, 0] }}
        transition={{ duration: 0.42, ease: ease.inOut, delay: T.nudge, times: [0, 0.45, 1] }}
      >
        <DownArrow />
      </motion.div>

      {/* Same row as the empty state's "snip.to/ + slug roll": same size, height, centring. */}
      <div
        className="mt-[22px] flex h-[2.1667em] items-center justify-center font-display text-navy"
        style={{
          fontSize: fitSize(display.length + Math.max(code.length, LONGEST_EXAMPLE.length), 60),
        }}
      >
        <a
          ref={linkRef}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center rounded-sm whitespace-nowrap transition-opacity duration-[120ms] hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
        >
          <span className="sr-only">{`${display}${code}`}</span>
          <motion.span
            aria-hidden
            layout={reduce ? false : "position"}
            transition={{ layout: { type: "spring", stiffness: 300, damping: 34 } }}
            className="leading-[1.2] font-light tracking-[-0.03em]"
          >
            {display}
          </motion.span>
          <motion.span
            aria-hidden
            layout={reduce ? false : "position"}
            transition={{ layout: { type: "spring", stiffness: 300, damping: 34 } }}
            className="grid font-normal tracking-[-0.02em] italic"
          >
            {reserve && (
              <span className="invisible leading-[1.1] [grid-area:1/1]">{LONGEST_EXAMPLE}</span>
            )}
            {/* The mask: letters rise from below its edge. Padding keeps italic overhang. */}
            <span className="-my-[0.12em] inline-flex overflow-hidden py-[0.12em] pr-[0.1em] leading-[1.1] [grid-area:1/1]">
              {code.split("").map((ch, i) => (
                <motion.span
                  key={`${code}-${i}`}
                  className="inline-block"
                  initial={reduce ? { opacity: 0 } : { y: "115%", rotate: 8 }}
                  animate={{ opacity: 1, y: "0%", rotate: 0 }}
                  transition={reduce ? fade : { ...letterSpring, delay: T.slug + i * LETTER }}
                >
                  {ch}
                </motion.span>
              ))}
            </span>
          </motion.span>
        </a>
      </div>

      <motion.div
        className="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 font-sans text-base leading-5"
        initial="hidden"
        animate="show"
        variants={{
          hidden: {},
          show: { transition: reduce ? {} : { staggerChildren: 0.07, delayChildren: done - 0.08 } },
        }}
      >
        <Item reduce={reduce}>
          <CopyButton state={copy} onCopy={onCopy} />
        </Item>
        {/* TODO(second pass): "QR code" — inline popover with a client-side SVG QR of `url`. */}
        {/* TODO(second pass): "Share" — navigator.share({ url }), falling back to onCopy. */}
        {/* TODO(second pass): "Rename" — only while click_count === 0, via renameLink(id, code). */}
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
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(6px)" },
        show: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: reduce ? { duration: dur.xs } : { type: "spring", stiffness: 380, damping: 32 },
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
      whileTap={reduce ? undefined : { scale: 0.96 }}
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
          "inline-flex items-center gap-1.5 [grid-area:1/1] " +
          (copied
            ? "font-semibold text-navy"
            : "text-slate transition-opacity duration-[120ms] hover:opacity-60") +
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
