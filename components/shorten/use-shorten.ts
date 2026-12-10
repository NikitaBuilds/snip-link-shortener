"use client";

import {
  useMutation,
  useMutationState,
  useQueryClient,
  type Mutation,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { createLink, type CreateLinkResult } from "@/app/actions";
import { linkKeys, type Link } from "@/components/dashboard/queries";
import type { CreateLinkInput } from "@/lib/schemas";

export const shortenKey = ["shorten"] as const;

/** createLink input plus which input on the page sent it ("hero", "footer" …). */
export type ShortenVariables = CreateLinkInput & { source?: string };

export type ShortenEntry = {
  status: "idle" | "pending" | "success" | "error";
  variables: ShortenVariables | undefined;
  /** The server's answer (ok or a typed failure); undefined while pending or on a network error. */
  result: CreateLinkResult | undefined;
  submittedAt: number;
};

/**
 * The shared shorten flow. Every input on the page calls `shorten()`; all of them read
 * the same `latest` / `lastLink`, because the state lives in React Query's mutation cache
 * (mutationKey ["shorten"]), not in the component.
 */
export function useShorten() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationKey: shortenKey,
    // `source` is UI-only; send just the createLink fields.
    mutationFn: async ({ url, alias, expiresIn }: ShortenVariables) =>
      createLink({ url, alias, expiresIn }),
    onSuccess: (result) => {
      if (!result.ok) return;
      // Only touch a list that has been loaded; otherwise the refetch below fills it.
      queryClient.setQueryData<Link[]>(linkKeys.all, (old) =>
        old ? [result.link, ...old.filter((link) => link.id !== result.link.id)] : old,
      );
      void queryClient.invalidateQueries({ queryKey: linkKeys.all });
    },
    onError: () => toast.error("Couldn't reach the server. Try again."),
  });

  const entries = useMutationState<ShortenEntry>({
    filters: { mutationKey: shortenKey },
    select: (m) => ({
      status: m.state.status,
      variables: m.state.variables as ShortenVariables | undefined,
      result: m.state.data as CreateLinkResult | undefined,
      submittedAt: m.state.submittedAt,
    }),
  });

  const latest: ShortenEntry | undefined = entries.at(-1);
  const lastLink = findLastLink(entries);

  /** Forget every shorten result on the page (e.g. "Shorten another"). */
  function clear() {
    const cache = queryClient.getMutationCache();
    cache.findAll({ mutationKey: shortenKey }).forEach((m: Mutation) => cache.remove(m));
  }

  return {
    /** Fire a shorten. Resolves with the typed result (also stored for every reader). */
    shorten: mutation.mutateAsync,
    /** This input's own call. */
    own: mutation,
    /** True while any shorten on the page is in flight. */
    isPending: entries.some((entry) => entry.status === "pending"),
    /** The most recent shorten from any input. */
    latest,
    /** The most recently created link from any input (survives a later failed attempt). */
    lastLink,
    clear,
  };
}

function findLastLink(entries: ShortenEntry[]): Link | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    const result = entries[i].result;
    if (result?.ok) return result.link;
  }
  return undefined;
}
