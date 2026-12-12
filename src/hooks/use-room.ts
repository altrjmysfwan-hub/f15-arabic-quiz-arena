import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { GameAction } from "@/lib/game-logic";
import { getRoomStateFn, roomActionFn } from "@/lib/game.functions";
import { loadSession, type Session } from "@/lib/session";

export const roomKey = (code: string) => ["room", code] as const;

export type RoomResult = Awaited<ReturnType<typeof getRoomStateFn>>;
export type RoomState = Extract<RoomResult, { status: "ok" }>["state"];

/** undefined while the device's saved membership is still being read. */
export function useSession(code: string) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    setSession(loadSession(code));
  }, [code]);
  return [session, setSession] as const;
}

export function useRoomQuery(code: string, session: Session | null | undefined) {
  const fetchState = useServerFn(getRoomStateFn);
  return useQuery({
    queryKey: [...roomKey(code), session?.playerId ?? null],
    queryFn: () =>
      fetchState({
        data: session ? { code, playerId: session.playerId, token: session.token } : { code },
      }),
    enabled: session !== undefined && code.length === 6,
    placeholderData: keepPreviousData,
    // Safety net only: live updates arrive through useRoomRealtime.
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });
}

/** Refetches the room whenever the database rings this room's doorbell. */
export function useRoomRealtime(code: string, roomId: string | null) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!roomId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscribedBefore = false;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: roomKey(code) });
      }, 80);
    };
    const channel = supabase
      .channel(`room:${roomId}`)
      .on("broadcast", { event: "changed" }, refresh)
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (subscribedBefore) refresh(); // reconnected: missed events are not replayed
        subscribedBefore = true;
      });
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [code, roomId, queryClient]);
}

export function useRoomAction(code: string, session: Session | null | undefined) {
  const act = useServerFn(roomActionFn);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: GameAction) => {
      if (!session) throw new Error("لم تعد عضواً في هذه الغرفة");
      let result: Awaited<ReturnType<typeof act>>;
      try {
        result = await act({
          data: { code, playerId: session.playerId, token: session.token, action },
        });
      } catch {
        throw new Error("تعذر الاتصال، تحقق من الإنترنت وحاول مرة أخرى");
      }
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: roomKey(code) }),
  });
}

export type RoomAction = ReturnType<typeof useRoomAction>;
