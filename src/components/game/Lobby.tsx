import { Check, Copy, Crown, Minus, Play, Plus, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { RoomAction, RoomState } from "@/hooks/use-room";
import { maxRoundsFor } from "@/lib/game-logic";
import { cn } from "@/lib/utils";

type Draft = { totalRounds: number; categoryIds: string[] };

const sameDraft = (a: Draft, b: Draft) =>
  a.totalRounds === b.totalRounds &&
  a.categoryIds.length === b.categoryIds.length &&
  a.categoryIds.every((id) => b.categoryIds.includes(id));

export function Lobby({ state, action }: { state: RoomState; action: RoomAction }) {
  const { room, me, players, categories } = state;
  const server: Draft = { totalRounds: room.totalRounds, categoryIds: room.categoryIds };
  // The host's taps show at once; the draft is dropped when the saved settings catch up.
  const [draft, setDraft] = useState<Draft | null>(null);
  const shown = draft ?? server;
  const serverKey = `${server.totalRounds}:${server.categoryIds.join(",")}`;
  useEffect(() => {
    setDraft((current) => (current && sameDraft(current, server) ? null : current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey]);

  const counts: Record<string, number> = {};
  for (const category of categories) counts[category.id] = category.count;
  const maxRounds = Math.max(1, maxRoundsFor(shown.categoryIds, counts));

  const save = (next: Draft) => {
    const clamped = {
      categoryIds: next.categoryIds,
      totalRounds: Math.max(1, Math.min(next.totalRounds, maxRoundsFor(next.categoryIds, counts))),
    };
    setDraft(clamped);
    action.mutate({ type: "settings", ...clamped }, { onError: () => setDraft(null) });
  };

  const toggleCategory = (id: string) => {
    const selected = shown.categoryIds.includes(id);
    if (selected && shown.categoryIds.length === 1) {
      toast.error("اختر تصنيفاً واحداً على الأقل");
      return;
    }
    save({
      totalRounds: shown.totalRounds,
      categoryIds: selected ? shown.categoryIds.filter((c) => c !== id) : [...shown.categoryIds, id],
    });
  };

  const link = typeof window === "undefined" ? "" : `${window.location.origin}/room/${room.code}`;
  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      toast.error("تعذر النسخ، انسخ الرمز يدوياً");
    }
  };
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "F-15", text: `انضم إلى غرفتي في F-15 بالرمز ${room.code}`, url: link });
        return;
      } catch {
        return; // the player closed the share sheet
      }
    }
    await copy(link, "تم نسخ رابط الغرفة");
  };

  return (
    <div className="space-y-5">
      <section className="bg-wood rounded-3xl p-6 text-center text-primary-foreground shadow-soft">
        <p className="text-sm opacity-85">رمز الغرفة — شاركه مع أصدقائك</p>
        <p dir="ltr" data-testid="room-code" className="mt-1 font-display text-6xl tracking-[0.18em] sm:text-7xl">
          {room.code}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-xl px-4"
            onClick={() => copy(room.code, "تم نسخ رمز الغرفة")}
          >
            <Copy /> نسخ الرمز
          </Button>
          <Button type="button" variant="secondary" className="h-11 rounded-xl px-4" onClick={share}>
            <Share2 /> مشاركة الرابط
          </Button>
        </div>
      </section>

      <section className="rounded-3xl border bg-card p-5 shadow-soft" aria-labelledby="players-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="players-title" className="text-lg font-extrabold">
            اللاعبون
          </h2>
          <span data-testid="player-count" className="rounded-full bg-secondary px-3 py-1 text-sm font-bold text-primary">
            {players.length}
          </span>
        </div>
        <ul className="mt-4 flex flex-wrap gap-2">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-gold/25 px-3 py-1.5 text-sm font-bold text-gold-foreground">
            <Crown className="size-4" />
            {state.hostName} <span className="font-medium opacity-70">(القائد)</span>
          </li>
          {players.map((player) => (
            <li
              key={player.id}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-sm font-bold",
                player.id === me.id && "ring-2 ring-primary/50",
              )}
            >
              {player.name}
              {me.isHost && (
                <button
                  type="button"
                  onClick={() => action.mutate({ type: "remove", targetId: player.id })}
                  className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                  aria-label={`إزالة ${player.name}`}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {players.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">بانتظار انضمام اللاعبين…</p>
        )}
      </section>

      <section className="rounded-3xl border bg-card p-5 shadow-soft" aria-labelledby="settings-title">
        <h2 id="settings-title" className="text-lg font-extrabold">
          إعدادات اللعبة
        </h2>
        {!me.isHost && (
          <p className="mt-1 text-sm text-muted-foreground">قائد الغرفة هو من يحدد الإعدادات.</p>
        )}

        <div className="mt-4 flex items-center justify-between gap-4">
          <div>
            <p className="font-bold">عدد الجولات</p>
            <p className="text-sm text-muted-foreground">سؤال واحد في كل جولة</p>
          </div>
          <div className="flex items-center gap-2">
            {me.isHost && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11 rounded-xl"
                disabled={shown.totalRounds <= 1}
                onClick={() => save({ ...shown, totalRounds: shown.totalRounds - 1 })}
                aria-label="تقليل عدد الجولات"
              >
                <Minus />
              </Button>
            )}
            <span data-testid="rounds" className="w-12 text-center font-display text-3xl text-primary">
              {shown.totalRounds}
            </span>
            {me.isHost && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11 rounded-xl"
                disabled={shown.totalRounds >= maxRounds}
                onClick={() => save({ ...shown, totalRounds: shown.totalRounds + 1 })}
                aria-label="زيادة عدد الجولات"
              >
                <Plus />
              </Button>
            )}
          </div>
        </div>

        <p className="mt-5 font-bold">التصنيفات</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {categories.map((category) => {
            const selected = shown.categoryIds.includes(category.id);
            return (
              <button
                key={category.id}
                type="button"
                disabled={!me.isHost}
                aria-pressed={selected}
                onClick={() => toggleCategory(category.id)}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-start text-sm font-bold transition-colors",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground",
                  me.isHost ? "cursor-pointer" : "cursor-default",
                  !selected && !me.isHost && "opacity-50",
                )}
              >
                <span aria-hidden>{category.emoji}</span>
                <span className="min-w-0 flex-1 truncate">{category.name}</span>
                {selected && <Check className="size-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>

      {me.isHost ? (
        <Button
          type="button"
          variant="wood"
          size="xl"
          className="h-14 w-full text-lg"
          disabled={players.length === 0 || action.isPending}
          onClick={() => action.mutate({ type: "start" })}
        >
          <Play /> {players.length === 0 ? "بانتظار انضمام اللاعبين" : "ابدأ اللعبة"}
        </Button>
      ) : (
        <p className="rounded-2xl bg-secondary p-4 text-center font-bold text-secondary-foreground">
          أنت في الغرفة! بانتظار أن يبدأ القائد اللعبة…
        </p>
      )}
    </div>
  );
}
