import { ChevronLeft, Eye, EyeOff, Flag } from "lucide-react";
import { useState } from "react";

import { Scoreboard } from "@/components/game/Scoreboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RoomAction, RoomState } from "@/hooks/use-room";
import { MAX_POINTS, POINT_PRESETS } from "@/lib/game-logic";
import { cn } from "@/lib/utils";

export function Playing({ state, action }: { state: RoomState; action: RoomAction }) {
  const { room, me, question, players, awards } = state;
  const [points, setPoints] = useState<number>(10);
  const [custom, setCustom] = useState("");
  const isLast = room.currentRound >= room.totalRounds;
  const progress = Math.round((room.currentRound / room.totalRounds) * 100);

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl border bg-card shadow-soft">
        <div className="bg-wood px-5 py-4 text-primary-foreground">
          <div className="flex items-center justify-between gap-3">
            <p data-testid="round-label" className="font-bold">
              الجولة {room.currentRound} من {room.totalRounds}
            </p>
            {question && (
              <span className="rounded-full bg-primary-foreground/15 px-3 py-1 text-sm font-bold">
                {question.categoryEmoji} {question.categoryName}
              </span>
            )}
          </div>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary-foreground/20"
            role="progressbar"
            aria-valuenow={room.currentRound}
            aria-valuemin={1}
            aria-valuemax={room.totalRounds}
          >
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="px-5 py-8 text-center sm:px-8 sm:py-10">
          <h2 data-testid="question-text" className="text-2xl leading-relaxed font-extrabold text-balance sm:text-3xl">
            {question?.text ?? "…"}
          </h2>

          {question?.answer != null ? (
            <div
              className={cn(
                "mx-auto mt-6 max-w-md rounded-2xl border px-4 py-4",
                room.answerRevealed ? "border-success/40 bg-success-soft" : "border-dashed bg-secondary/60",
              )}
            >
              <p className="text-xs font-bold text-muted-foreground">
                {room.answerRevealed ? "الإجابة الصحيحة" : "الإجابة — تظهر لك فقط"}
              </p>
              <p data-testid="answer-text" className="mt-1 text-xl font-extrabold">
                {question.answer}
              </p>
            </div>
          ) : (
            <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-secondary px-4 py-2 text-sm font-bold text-muted-foreground">
              <EyeOff className="size-4" /> الإجابة مخفية حتى يكشفها القائد
            </p>
          )}
        </div>

        {me.isHost && (
          <div className="grid gap-2 border-t bg-secondary/40 p-4 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              size="xl"
              disabled={room.answerRevealed || action.isPending}
              onClick={() => action.mutate({ type: "reveal" })}
            >
              <Eye /> {room.answerRevealed ? "تم كشف الإجابة" : "كشف الإجابة للجميع"}
            </Button>
            <Button
              type="button"
              variant="wood"
              size="xl"
              disabled={action.isPending}
              onClick={() => action.mutate({ type: "next", round: room.currentRound })}
            >
              {isLast ? (
                <>
                  <Flag /> إنهاء اللعبة
                </>
              ) : (
                <>
                  السؤال التالي <ChevronLeft />
                </>
              )}
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-3xl border bg-card p-5 shadow-soft" aria-labelledby="scores-title">
        <h2 id="scores-title" className="text-lg font-extrabold">
          {me.isHost ? "من أجاب إجابة صحيحة؟" : "لوحة النتائج"}
        </h2>

        {me.isHost && (
          <div className="mt-3">
            <p className="text-sm text-muted-foreground">اختر عدد النقاط ثم اضغط على زر اللاعب لإضافتها.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {POINT_PRESETS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={points === value && custom === ""}
                  onClick={() => {
                    setPoints(value);
                    setCustom("");
                  }}
                  className={cn(
                    "h-11 min-w-12 cursor-pointer rounded-xl border px-3 font-display text-xl",
                    points === value && custom === ""
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card text-primary",
                  )}
                >
                  {value}
                </button>
              ))}
              <Input
                dir="ltr"
                inputMode="numeric"
                aria-label="عدد نقاط آخر"
                placeholder="آخر"
                value={custom}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setCustom(digits);
                  const value = Math.min(MAX_POINTS, Number(digits));
                  if (value >= 1) setPoints(value);
                }}
                className="h-11 w-20 rounded-xl text-center text-base md:text-base"
              />
            </div>
          </div>
        )}

        <div className="mt-4">
          <Scoreboard
            players={players}
            meId={me.id}
            awards={awards}
            highlightLeader
            {...(me.isHost
              ? {
                  onUndo: (eventId: string) => action.mutate({ type: "undo", eventId }),
                  renderAction: (player: RoomState["players"][number]) => (
                    <Button
                      type="button"
                      variant="wood"
                      className="h-11 rounded-xl px-3 font-display text-xl"
                      onClick={() => action.mutate({ type: "award", targetId: player.id, points })}
                      aria-label={`أضف ${points} نقطة لـ ${player.name}`}
                    >
                      <span dir="ltr">+{points}</span>
                    </Button>
                  ),
                }
              : {})}
          />
        </div>
      </section>
    </div>
  );
}
