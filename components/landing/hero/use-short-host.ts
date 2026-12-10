"use client";

import { useSyncExternalStore } from "react";
import { shortUrl } from "@/components/dashboard/queries";

const noopSubscribe = () => () => {};

/** Host of the short links ("snip.to", or "localhost:3000" in dev). "snip.to" during SSR. */
export function useShortHost(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => shortUrl("x").replace(/^https?:\/\//, "").replace(/\/x$/, ""),
    () => "snip.to",
  );
}

/** Font size that keeps `chars` characters of the display serif on one line, capped at `max` px. */
export function fitSize(chars: number, max: number, perChar = 0.46): string {
  return `min(${max}px, calc((100vw - 2.5rem) / ${(chars * perChar).toFixed(2)}))`;
}
