import { Link } from "@tanstack/react-router";
import { Home, RotateCcw, Trophy } from "lucide-react";

import { Scoreboard } from "@/components/game/Scoreboard";
import { Button } from "@/components/ui/button";
import type { RoomAction, RoomState } from "@/hooks/use-room";
import { rankPlayers } from "@/lib/game-logic";

export function Finished({ state, action }: { state: RoomState; action: RoomAction }) {
  const { me, players } = state;
  const winners = rankPlayers(players).filter((p) => p.rank === 1 && p.score > 0);

  return (
    <div className="space-y-5">
      <section className="bg-wood rounded-3xl px-6 py-9 text-center text-primary-foreground shadow-soft">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-gold text-gold-foreground">
          <Trophy className="size-8" />
        </span>
        <p className="mt-4 text-sm opacity-85">انتهت اللعبة</p>
        {winners.length > 0 ? (
          <>
            <h2 data-testid="winner" className="mt-1 text-3xl font-extrabold sm:text-4xl">
              {winners.map((w) => w.name).join(" و ")}
            </h2>
            <p className="mt-2 opacity-90">
              {winners.length > 1 ? "تعادل في المركز الأول" : "الفائز بالمركز الأول"} —{" "}
              {winners[0]?.score} نقطة
            </p>
          </>
        ) : (
          <h2 className="mt-1 text-2xl font-extrabold">لم يحصل أحد على نقاط</h2>
        )}
      </section>

      <section className="rounded-3xl border bg-card p-5 shadow-soft" aria-labelledby="final-title">
        <h2 id="final-title" className="mb-4 text-lg font-extrabold">
          النتائج النهائية
        </h2>
        <Scoreboard players={players} meId={me.id} highlightLeader />
      </section>

      <div className="grid gap-2 sm:grid-cols-2">
        {me.isHost && (
          <Button
            type="button"
            variant="wood"
            size="xl"
            disabled={action.isPending}
            onClick={() => action.mutate({ type: "again" })}
          >
            <RotateCcw /> لعبة جديدة بنفس اللاعبين
          </Button>
        )}
        <Button asChild variant="outline" size="xl">
          <Link to="/">
            <Home /> الصفحة الرئيسية
          </Link>
        </Button>
      </div>
    </div>
  );
}
