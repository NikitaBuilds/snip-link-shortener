"use client";

// Lenis smooth scroll for the landing page only (dashboard keeps native scrolling).
// Off under prefers-reduced-motion. Anchor links (#hero, #pricing) glide via `anchors`.
import "lenis/dist/lenis.css";
import { ReactLenis } from "lenis/react";
import { useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  return (
    <ReactLenis
      root
      options={{
        lerp: 0.1,
        wheelMultiplier: 1,
        anchors: { offset: 0, duration: 1.2 },
        autoRaf: true,
      }}
    >
      {children}
    </ReactLenis>
  );
}
