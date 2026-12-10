"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { RealtimeChannelOptions } from "@supabase/supabase-js";

/** Honest connection state for a realtime feed. */
export type LiveStatus = "connecting" | "live" | "offline";

type Base = { status: LiveStatus };

type StartContext<S extends Base> = {
  queryClient: QueryClient;
  set: (patch: Partial<S>) => void;
};

export type LiveSource<S extends Base> = {
  /** Start (or join) the feed. Returns a release function. */
  acquire: (queryClient: QueryClient) => () => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => S;
  getServerSnapshot: () => S;
};

/**
 * A ref-counted realtime feed: however many components mount it, one channel runs.
 * Teardown is deferred a tick so StrictMode's mount/unmount/mount doesn't churn the socket.
 */
export function createLiveSource<S extends Base>(
  initial: S,
  start: (ctx: StartContext<S>) => () => void,
): LiveSource<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  let refs = 0;
  let stop: (() => void) | null = null;
  let pendingStop: ReturnType<typeof setTimeout> | null = null;

  const set = (patch: Partial<S>) => {
    const changed = (Object.keys(patch) as (keyof S)[]).some(
      (key) => patch[key] !== state[key],
    );
    if (!changed) return;
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  return {
    acquire(queryClient) {
      refs += 1;
      if (pendingStop) {
        clearTimeout(pendingStop);
        pendingStop = null;
      }
      stop ??= start({ queryClient, set });
      let released = false;
      return () => {
        if (released) return;
        released = true;
        refs -= 1;
        if (refs > 0) return;
        pendingStop = setTimeout(() => {
          pendingStop = null;
          if (refs > 0 || !stop) return;
          stop();
          stop = null;
          set(initial);
        }, 0);
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
  };
}

/** Mount a feed for the lifetime of the calling component and read its state. */
export function useLiveSource<S extends Base>(source: LiveSource<S>): S {
  const queryClient = useQueryClient();
  useEffect(() => source.acquire(queryClient), [source, queryClient]);
  return useLiveSnapshot(source);
}

/** Read a feed's state without mounting it. */
export function useLiveSnapshot<S extends Base>(source: LiveSource<S>): S {
  return useSyncExternalStore(source.subscribe, source.getSnapshot, source.getServerSnapshot);
}

/** Run `fn` when the tab becomes visible again; mark offline when the browser drops the network. */
export function watchWindow(handlers: { onVisible: () => void; onOffline: () => void }) {
  const onVisibility = () => {
    if (document.visibilityState === "visible") handlers.onVisible();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("offline", handlers.onOffline);
  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("offline", handlers.onOffline);
  };
}

/** Trailing throttle per key: bursts of calls collapse into one run every `ms`. */
export function createKeyedThrottle(ms: number) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    run(key: string, fn: () => void) {
      if (timers.has(key)) return;
      timers.set(
        key,
        setTimeout(() => {
          timers.delete(key);
          fn();
        }, ms),
      );
    },
    clear() {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    },
  };
}

let topicSeq = 0;
/** A fresh channel topic. `supabase.channel()` returns an existing channel for a reused topic, even one still leaving. */
export function uniqueTopic(name: string): string {
  topicSeq += 1;
  return `${name}:${Date.now().toString(36)}${topicSeq}`;
}

/**
 * Hold SUBSCRIBED until the server confirms postgres_changes are streaming, so
 * 'live' means changes really flow (without it, events right after join can be missed).
 */
export const WAIT_FOR_CHANGES: RealtimeChannelOptions = {
  config: { postgres_changes_options: { wait: true } },
};
