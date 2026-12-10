"use client";

import type { QueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import { linkKeys, type Link } from "@/components/dashboard/queries";
import {
  createKeyedThrottle,
  createLiveSource,
  uniqueTopic,
  WAIT_FOR_CHANGES,
  useLiveSnapshot,
  useLiveSource,
  watchWindow,
  type LiveStatus,
} from "./live-source";

export type LiveLinksState = {
  /** 'offline' also when there is no session (nothing of yours to watch yet): check `userId`. */
  status: LiveStatus;
  userId: string | null;
};

/** Realtime rows carry every column; keep only what the app's cache holds. */
function toLink(row: Link): Link {
  return {
    id: row.id,
    code: row.code,
    url: row.url,
    is_active: row.is_active,
    expires_at: row.expires_at,
    click_count: row.click_count,
    last_clicked_at: row.last_clicked_at,
    created_at: row.created_at,
  };
}

function byNewest(a: Link, b: Link) {
  return b.created_at.localeCompare(a.created_at);
}

/**
 * Refetch the list (and every ["links", id, ...] query by prefix) unless a
 * mutation is in flight: its own onSettled refetches, and refetching now
 * would overwrite its optimistic state.
 */
function refetchLinks(queryClient: QueryClient) {
  if (queryClient.isMutating() > 0) return;
  void queryClient.invalidateQueries({ queryKey: linkKeys.all }, { cancelRefetch: false });
}

function applyInsert(queryClient: QueryClient, link: Link) {
  queryClient.setQueryData<Link[]>(linkKeys.all, (old) => {
    if (!old) return old;
    if (old.some((l) => l.id === link.id)) {
      return old.map((l) => (l.id === link.id ? link : l));
    }
    return [link, ...old].sort(byNewest);
  });
  queryClient.setQueryData<Link | null>(linkKeys.one(link.id), link);
}

/** Returns true when the click count moved. */
function applyUpdate(queryClient: QueryClient, link: Link): boolean {
  // While the user's own edit is in flight, take only the server-owned fields
  // so a click event can't flash the pre-edit url/is_active/expires_at back.
  const patch: Partial<Link> =
    queryClient.isMutating() > 0
      ? { click_count: link.click_count, last_clicked_at: link.last_clicked_at }
      : link;

  let clicksMoved = false;
  const merge = (current: Link): Link => {
    if (current.click_count !== link.click_count) clicksMoved = true;
    return { ...current, ...patch };
  };

  queryClient.setQueryData<Link[]>(linkKeys.all, (old) =>
    old?.map((l) => (l.id === link.id ? merge(l) : l)),
  );
  queryClient.setQueryData<Link | null>(linkKeys.one(link.id), (old) =>
    old ? merge(old) : old,
  );
  return clicksMoved;
}

function applyDelete(queryClient: QueryClient, id: string) {
  queryClient.setQueryData<Link[]>(linkKeys.all, (old) => old?.filter((l) => l.id !== id));
  if (queryClient.getQueryData(linkKeys.one(id)) !== undefined) {
    queryClient.setQueryData<Link | null>(linkKeys.one(id), null);
  }
}

const linksSource = createLiveSource<LiveLinksState>(
  { status: "offline", userId: null },
  ({ queryClient, set }) => {
    const supabase = createClient();
    // Stats/trend RPCs after clicks: at most one per link per second.
    const statsThrottle = createKeyedThrottle(1000);
    let channel: RealtimeChannel | null = null;
    let generation = 0;
    let currentUid: string | null = null;
    let initialised = false;

    const dropChannel = () => {
      if (channel) void supabase.removeChannel(channel);
      channel = null;
    };

    const connect = async (uid: string | null) => {
      const gen = ++generation;
      dropChannel();
      if (!uid) {
        set({ status: "offline", userId: null });
        return;
      }
      set({ status: "connecting", userId: uid });
      const startedAt = Date.now();

      // Make sure the socket carries this user's JWT before joining: RLS on
      // `links` decides which rows' changes we receive.
      try {
        await supabase.realtime.setAuth();
      } catch {
        // The join below reports the failure through its status callback.
      }
      if (gen !== generation) return;

      let joinedBefore = false;
      const filter = `user_id=eq.${uid}`;
      channel = supabase
        .channel(uniqueTopic(`links:${uid}`), WAIT_FOR_CHANGES)
        .on<Link>(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "links", filter },
          (payload) => applyInsert(queryClient, toLink(payload.new)),
        )
        .on<Link>(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "links", filter },
          (payload) => {
            const link = toLink(payload.new);
            if (applyUpdate(queryClient, link)) {
              statsThrottle.run(link.id, () => {
                const opts = { refetchType: "active" as const };
                void queryClient.invalidateQueries({ queryKey: linkKeys.stats(link.id), ...opts });
                void queryClient.invalidateQueries({ queryKey: linkKeys.trendAll(link.id), ...opts });
              });
            }
          },
        )
        // DELETE can't be filtered: Postgres only ships the primary key of a
        // deleted row. Removing an id we don't hold is a no-op.
        .on<Link>(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "links" },
          (payload) => {
            if (typeof payload.old.id === "string") applyDelete(queryClient, payload.old.id);
          },
        )
        .subscribe((state) => {
          if (gen !== generation) return;
          if (state === "SUBSCRIBED") {
            set({ status: "live" });
            // Reconnect: we may have missed events. First join: refetch only if
            // the cached list predates the subscription.
            const fetchedAt = queryClient.getQueryState(linkKeys.all)?.dataUpdatedAt ?? 0;
            if (joinedBefore || fetchedAt < startedAt) refetchLinks(queryClient);
            joinedBefore = true;
          } else {
            // CHANNEL_ERROR / TIMED_OUT / CLOSED. realtime-js rejoins on its own;
            // we flip back to 'live' on the next SUBSCRIBED.
            set({ status: "offline" });
          }
        });
    };

    const adoptUser = (uid: string | null) => {
      if (initialised && uid === currentUid) return; // token refresh: supabase-js updates the socket
      const userChanged = initialised;
      initialised = true;
      currentUid = uid;
      // Deferred: never call Supabase inside the auth callback (it holds the auth lock).
      setTimeout(() => {
        void connect(uid);
        if (userChanged) refetchLinks(queryClient);
      }, 0);
    };

    // Client-side auth events: INITIAL_SESSION on registration, then SIGNED_IN,
    // SIGNED_OUT, TOKEN_REFRESHED...
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      adoptUser(session?.user.id ?? null);
    });

    // The first shorten signs in anonymously inside a server action, which only
    // writes the auth cookie: the browser client emits no event. So after every
    // real fetch of the list, re-read the session (getSession reads the cookie).
    let checking = false;
    const syncSession = async () => {
      if (checking) return;
      checking = true;
      try {
        const { data } = await supabase.auth.getSession();
        adoptUser(data.session?.user.id ?? null);
      } finally {
        checking = false;
      }
    };
    const unsubscribeCache = queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "success" &&
        !event.action.manual &&
        event.query.queryKey.length === 1 &&
        event.query.queryKey[0] === linkKeys.all[0]
      ) {
        void syncSession();
      }
    });

    const unwatch = watchWindow({
      onVisible: () => {
        if (currentUid) refetchLinks(queryClient);
      },
      onOffline: () => set({ status: "offline" }),
    });

    return () => {
      generation += 1;
      subscription.unsubscribe();
      unsubscribeCache();
      unwatch();
      statsThrottle.clear();
      dropChannel();
    };
  },
);

/**
 * Keeps the links cache (["links"] and ["links", id]) in sync with the database
 * over one realtime channel per visitor. Safe to call from several components:
 * they share the channel. Read the data with useLinks() / useLink(id).
 */
export function useLiveLinks(): LiveLinksState {
  return useLiveSource(linksSource);
}

/** Read the links feed's state without mounting it. */
export function useLiveLinksState(): LiveLinksState {
  return useLiveSnapshot(linksSource);
}
