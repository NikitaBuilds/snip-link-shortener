"use client";

import { useEffect, useRef, useState } from "react";

/** Live numbers change on screen at most this often; bursts in between are merged. */
export const UPDATE_EVERY_MS = 800;

export type ThrottledCount = {
  /** What to show. Null until the first real value arrives. */
  value: number | null;
  /** Change since the previous shown value (merged across a burst). 0 for the first value. */
  delta: number;
  /** Bumps once per visual update after the first value. Use it as an animation key. */
  tick: number;
};

/**
 * Follows a live number, but lets it change visually at most once per `ms`.
 * The first real value is taken straight away (no tick); later changes are
 * trailing-throttled, so ten clicks in a second become one "+10".
 */
export function useThrottledCount(
  target: number | null,
  ms: number = UPDATE_EVERY_MS,
): ThrottledCount {
  const [shown, setShown] = useState<ThrottledCount>({ value: target, delta: 0, tick: 0 });

  // First real value: adopt it during render (no effect round-trip, no tick).
  if (shown.value === null && target !== null) {
    setShown({ value: target, delta: 0, tick: 0 });
  }

  const latest = useRef(target);
  const lastAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latest.current = target;
    if (target === null || shown.value === null || target === shown.value) return;
    if (timer.current) return; // a flush is already queued; it will read the latest value
    const wait = Math.max(0, lastAt.current + ms - Date.now());
    timer.current = setTimeout(() => {
      timer.current = null;
      lastAt.current = Date.now();
      setShown((prev) => {
        const next = latest.current;
        if (next === null || prev.value === null || next === prev.value) return prev;
        return { value: next, delta: next - prev.value, tick: prev.tick + 1 };
      });
    }, wait);
  }, [target, shown.value, ms]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  return shown;
}
