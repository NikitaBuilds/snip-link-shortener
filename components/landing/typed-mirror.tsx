"use client";

// Draws the input's text as one span per letter so each new letter can arrive on its own:
// a short blur + rise. Typed letters land one by one; a paste cascades left → right.
// Letters keep stable ids across edits (common prefix/suffix diff), so only the letters
// that were actually inserted animate. While shortening, the letters breathe in a wave.
import { motion } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Glyph = { id: number; ch: string; delay: number };

/** Unique letter ids across the page (only ever increases). */
let glyphSeq = 0;

/** Total time a paste may take to cascade in, however long the link. */
const PASTE_BUDGET_S = 0.55;
const PASTE_STEP_S = 0.014;

function diff(prev: Glyph[], next: string, nextId: () => number): Glyph[] {
  const prevText = prev.map((g) => g.ch).join("");
  let p = 0;
  const max = Math.min(prevText.length, next.length);
  while (p < max && prevText[p] === next[p]) p++;
  let s = 0;
  while (
    s < max - p &&
    prevText[prevText.length - 1 - s] === next[next.length - 1 - s]
  )
    s++;
  const inserted = next.slice(p, next.length - s);
  const step = inserted.length > 2 ? Math.min(PASTE_STEP_S, PASTE_BUDGET_S / inserted.length) : 0;
  const born = inserted.split("").map((ch, k) => ({ id: nextId(), ch, delay: k * step }));
  return [
    ...prev.slice(0, p).map((g) => ({ ...g, delay: 0 })),
    ...born,
    ...prev.slice(prev.length - s).map((g) => ({ ...g, delay: 0 })),
  ];
}

export function TypedMirror({
  value,
  placeholder,
  scrollLeft,
  pending,
  reduce,
  className,
}: {
  value: string;
  placeholder: string;
  scrollLeft: number;
  pending: boolean;
  reduce: boolean | null;
  className?: string;
}) {
  const [state, setState] = useState<{ text: string; glyphs: Glyph[] }>({ text: "", glyphs: [] });
  // Derive glyphs during render when the value changes (no effect round-trip).
  let glyphs = state.glyphs;
  if (state.text !== value) {
    glyphs = diff(state.glyphs, value, () => ++glyphSeq);
    setState({ text: value, glyphs });
  }

  const boxRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const line = lineRef.current;
    if (!box || !line) return;
    setOverflow(line.scrollWidth > box.clientWidth + 1);
  }, [value]);

  const empty = value.length === 0;

  return (
    <div
      ref={boxRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 flex items-center overflow-hidden font-sans whitespace-pre [font-kerning:none] select-none",
        overflow
          ? "justify-start [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
          : "justify-center",
        className,
      )}
    >
      {/* Placeholder: drifts out as soon as there is text, back in when cleared. */}
      <motion.span
        className="absolute inset-x-0 text-center text-muted"
        initial={false}
        animate={
          empty
            ? { opacity: 1, y: 0, filter: "blur(0px)" }
            : { opacity: 0, y: reduce ? 0 : -6, filter: reduce ? "blur(0px)" : "blur(4px)" }
        }
        transition={{ duration: empty ? 0.35 : 0.18, ease: ease.out }}
      >
        {placeholder}
      </motion.span>

      <span
        ref={lineRef}
        className="relative text-navy"
        style={{ transform: overflow ? `translateX(${-scrollLeft}px)` : undefined }}
      >
        {glyphs.map((g, i) => (
          <motion.span
            key={g.id}
            className="inline-block"
            initial={
              reduce ? { opacity: 0 } : { opacity: 0, y: "0.32em", filter: "blur(6px)", scale: 0.92 }
            }
            animate={
              pending && !reduce
                ? {
                    opacity: [1, 0.35, 1],
                    y: 0,
                    filter: "blur(0px)",
                    scale: 1,
                    transition: {
                      opacity: { duration: 1.1, repeat: Infinity, ease: "easeInOut", delay: (i % 40) * 0.025 },
                    },
                  }
                : { opacity: 1, y: 0, filter: "blur(0px)", scale: 1 }
            }
            transition={
              reduce
                ? { duration: 0.12 }
                : { duration: 0.34, ease: ease.out, delay: g.delay }
            }
          >
            {g.ch}
          </motion.span>
        ))}
      </span>
    </div>
  );
}
