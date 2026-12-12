import { Check, Crown, Undo2 } from "lucide-react";
import type { ReactNode } from "react";

import { rankPlayers } from "@/lib/game-logic";
import { cn } from "@/lib/utils";
import type { RoomState } from "@/hooks/use-room";

type Props = {
  players: RoomState["players"];
  meId: string;
  /** Points added in the current round, shown beside the player who earned them. */
  awards?: RoomState["awards"];
  /** Host only: undo one of this round's awards. */
  onUndo?: (eventId: string) => void;
  /** Host only: the control shown at the end of each row. */
  renderAction?: (player: RoomState["players"][number]) => ReactNode;
  highlightLeader?: boolean;
};

export function Scoreboard({ players, meId, awards = [], onUndo, renderAction, highlightLeader }: Props) {
  const ranked = rankPlayers(players);
  if (ranked.length === 0) {
    return <p className="py-6 text-center text-muted-foreground">لا يوجد لاعبون في الغرفة</p>;
  }
  return (
    <ol className="space-y-2" aria-label="لوحة النتائج">
      {ranked.map((player) => {
        const mine = awards.filter((a) => a.playerId === player.id);
        const leader = highlightLeader && player.rank === 1 && player.score > 0;
        return (
          <li
            key={player.id}
            data-testid={`score-row-${player.name}`}
            className={cn(
              "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card px-3 py-2.5",
              player.id === meId && "border-primary/50 bg-secondary/60",
              leader && "border-gold bg-gold/15",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-xl bg-secondary font-display text-lg text-primary",
                leader && "bg-gold text-gold-foreground",
              )}
            >
              {leader ? <Crown className="size-4" /> : player.rank}
            </span>
            <div className="min-w-0">
              <p className="truncate font-bold">
                {player.name}
                {player.id === meId && (
                  <span className="ms-2 text-xs font-medium text-muted-foreground">(أنت)</span>
                )}
              </p>
              {mine.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {mine.map((award) => (
                    <span
                      key={award.id}
                      className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success"
                    >
                      <Check className="size-3" />
                      إجابة صحيحة <span dir="ltr">+{award.points}</span>
                      {onUndo && (
                        <button
                          type="button"
                          onClick={() => onUndo(award.id)}
                          className="ms-1 inline-flex items-center gap-0.5 rounded-full px-1 underline-offset-2 hover:underline"
                          aria-label={`تراجع عن ${award.points} نقطة لـ ${player.name}`}
                        >
                          <Undo2 className="size-3" />
                          تراجع
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-end">
                <span data-testid={`score-${player.name}`} className="font-display text-2xl leading-none text-primary">
                  {player.score}
                </span>
                <span className="block text-[11px] text-muted-foreground">نقطة</span>
              </span>
              {renderAction?.(player)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
