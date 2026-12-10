"use client";

// One glass card of the pile. The front card (slot 0) shows the full link and its actions;
// back cards show only "/code" and the click count. Both faces are always rendered and
// cross-fade, so a card can change slot without remounting.
import { useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { shortUrl, type Link } from "@/components/dashboard/queries";
import { DigitRoll } from "@/components/motion/digit-roll";
import { copyText } from "@/components/shorten/copy";
import { dur, ease, rise, spring, stagger } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  SLOTS,
  focusHeroInput,
  prettyDestination,
  relativeTime,
  shortParts,
} from "./pile";

/** Glass frame keeps its inset highlights; the drop shadow lives on its own layer. */
const GLASS_INSET = "inset 0 2px 0 rgba(255,255,255,0.9), inset 0 -2px 6px rgba(255,255,255,0.25)";
const CARD_BOX =
  "glass absolute inset-x-0 h-[260px] origin-top rounded-[30px] p-2.5 sm:h-[292px] sm:rounded-[34px] sm:p-3";
const INNER =
  "relative h-full overflow-hidden rounded-[21px] bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.55)] sm:rounded-[23px]";

type CardProps = {
  link: Link;
  slot: number;
  /** Cards in the pile (1–4). */
  count: number;
  revealed: boolean;
  reduce: boolean;
  now: number;
  live: boolean;
};

export function PileCard({ link, slot, count, revealed, reduce, now, live }: CardProps) {
  const look = SLOTS[slot];
  const front = slot === 0;
  // Back card first on reveal; on a re-slot the same order reads back → front.
  const delay = (count - 1 - slot) * stagger.items;
  const shown = { opacity: look.opacity, y: 0, scale: look.scale };

  return (
    <motion.div
      layout={reduce ? false : "position"}
      initial={reduce ? { opacity: 0, scale: look.scale } : { opacity: 0, y: -rise.card, scale: look.scale }}
      animate={revealed ? shown : undefined}
      exit={{ opacity: 0, transition: { duration: dur.s, ease: ease.in } }}
      transition={
        reduce
          ? { duration: dur.xs }
          : {
              ...spring.soft,
              delay,
              opacity: { duration: dur.m, ease: ease.out, delay },
              layout: { ...spring.soft, delay },
            }
      }
      className={cn(CARD_BOX, look.place)}
      style={{ zIndex: SLOTS.length - slot, boxShadow: GLASS_INSET }}
      inert={!front}
    >
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] shadow-[0_30px_70px_rgba(11,31,79,0.3)]"
        initial={false}
        animate={{ opacity: look.shadow }}
        transition={{ duration: dur.m, ease: ease.inOut }}
      />
      <div className={INNER}>
        <BackFace link={link} visible={!front} />
        <FrontFace link={link} visible={front} now={now} live={live} />
      </div>
    </motion.div>
  );
}

const faceFade = { duration: dur.s, ease: ease.inOut } as const;

function BackFace({ link, visible }: { link: Link; visible: boolean }) {
  return (
    <motion.div
      aria-hidden
      className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 px-6 pt-3 sm:px-8 sm:pt-[15px]"
      initial={false}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={faceFade}
    >
      <span className="min-w-0 truncate font-display text-[22px] leading-[28px] text-navy italic sm:text-[28px] sm:leading-[34px]">
        /{link.code}
      </span>
      <span className="shrink-0 pt-1 text-sm text-slate sm:text-base">
        <Clicks value={link.click_count} />
      </span>
    </motion.div>
  );
}

function FrontFace({
  link,
  visible,
  now,
  live,
}: {
  link: Link;
  visible: boolean;
  now: number;
  live: boolean;
}) {
  const { host, code } = shortParts(link.code);
  return (
    <motion.div
      className="absolute inset-0 flex flex-col justify-between px-6 py-6 sm:px-9 sm:py-[30px]"
      initial={false}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={faceFade}
      inert={!visible}
    >
      <div aria-hidden className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="truncate font-display text-[34px] leading-[40px] font-light tracking-[-0.03em] text-navy sm:text-[56px] sm:leading-[60px]">
            {host}
            <em className="font-normal">{code}</em>
          </p>
          <p className="truncate text-[15px] leading-[18px] text-slate">
            → {prettyDestination(link.url)}
          </p>
        </div>
        {now > 0 && (
          <p className="shrink-0 text-[13px] leading-4 text-slate">{relativeTime(link.created_at, now)}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex gap-[22px]">
          <CopyAction code={link.code} />
          <ShareAction code={link.code} />
        </div>
        <LiveCount value={link.click_count} live={live} />
      </div>
    </motion.div>
  );
}

const actionClass =
  "rounded-sm text-[15px] leading-[18px] text-navy underline decoration-1 underline-offset-4 transition-[text-underline-offset] duration-[120ms] hover:underline-offset-[6px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy";

function CopyAction({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const label = shortParts(code);

  async function copy() {
    const ok = await copyText(shortUrl(code));
    if (!ok) {
      toast.error("Couldn't copy the link. Try again.");
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <motion.button
      type="button"
      onClick={copy}
      whileTap={{ scale: 0.97 }}
      transition={spring.snappy}
      aria-label={copied ? "Copied" : `Copy ${label.host}${label.code}`}
      className={cn(actionClass, "grid font-semibold")}
    >
      {/* Both labels share one cell so the width never jumps. */}
      <span className={cn("col-start-1 row-start-1", copied && "invisible")}>Copy</span>
      <AnimatePresence initial={false}>
        {copied && (
          <motion.span
            key="copied"
            className="col-start-1 row-start-1 inline-flex items-center gap-1 whitespace-nowrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: dur.xs }}
          >
            Copied
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
              <motion.path
                d="M3 8.5l3 3 7-7"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: dur.s, ease: ease.out }}
              />
            </svg>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

const noopSubscribe = () => () => {};
function useCanShare(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );
}

/** Shown only where the Web Share API exists; Copy covers everyone else. */
function ShareAction({ code }: { code: string }) {
  const canShare = useCanShare();
  if (!canShare) return null;
  const label = shortParts(code);
  return (
    <motion.button
      type="button"
      onClick={() => {
        navigator.share({ url: shortUrl(code) }).catch(() => {
          // Dismissed or not allowed: nothing to report.
        });
      }}
      whileTap={{ scale: 0.97 }}
      transition={spring.snappy}
      aria-label={`Share ${label.host}${label.code}`}
      className={actionClass}
    >
      Share
    </motion.button>
  );
}

function Clicks({ value }: { value: number }) {
  return (
    <span className="inline-flex items-baseline gap-[0.3em] whitespace-nowrap">
      <DigitRoll value={value} />
      {value === 1 ? "click" : "clicks"}
    </span>
  );
}

/** Green dot + count. The dot pulses once when a real click arrives; grey and still when offline. */
function LiveCount({ value, live }: { value: number; live: boolean }) {
  const [first] = useState(value);
  return (
    <p aria-hidden className="flex items-center gap-2.5 text-[15px] leading-[18px] font-semibold text-navy">
      <span className="relative flex size-2 shrink-0">
        {live && value !== first && (
          <motion.span
            key={value}
            className="absolute inset-0 rounded-full bg-live-green motion-reduce:hidden"
            initial={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 0.9, ease: ease.out }}
          />
        )}
        <span className={cn("size-2 rounded-full", live ? "bg-live-green" : "bg-muted")} />
      </span>
      <span>
        <Clicks value={value} />
        {live && " · live"}
      </span>
    </p>
  );
}

/** 0 links: one card pointing at the hero input. No fake links. */
export function EmptyCard({ revealed, reduce }: { revealed: boolean; reduce: boolean }) {
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -rise.card }}
      animate={revealed ? { opacity: 1, y: 0 } : undefined}
      exit={{ opacity: 0, transition: { duration: dur.s, ease: ease.in } }}
      transition={reduce ? { duration: dur.xs } : spring.soft}
      className={cn(CARD_BOX, SLOTS[0].place)}
      style={{ zIndex: SLOTS.length, boxShadow: GLASS_INSET }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] shadow-[0_30px_70px_rgba(11,31,79,0.3)]"
      />
      <div className={cn(INNER, "flex flex-col items-center justify-center gap-4 px-6 text-center")}>
        <p className="font-display text-[28px] leading-[34px] font-light tracking-[-0.02em] text-navy sm:text-[36px] sm:leading-[44px]">
          Your links will <em className="font-normal">land here.</em>
        </p>
        <button
          type="button"
          onClick={() => focusHeroInput(reduce)}
          className={cn(actionClass, "font-semibold")}
        >
          Paste one above ↑
        </button>
      </div>
    </motion.div>
  );
}
