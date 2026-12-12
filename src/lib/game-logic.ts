import { z } from "zod";

// Client-safe game rules and input schemas shared by the browser and the game server.

export const CODE_LENGTH = 6;
export const MAX_NAME_LENGTH = 20;
export const MAX_PLAYERS = 30;
export const MAX_ROUNDS = 50;
export const MAX_POINTS = 1000;
export const POINT_PRESETS = [5, 10, 15, 20] as const;

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Accepts Latin, Arabic-Indic or Persian digits and returns Latin digits only. */
export function normalizeCode(input: string): string {
  let out = "";
  for (const ch of input) {
    const arabic = ARABIC_DIGITS.indexOf(ch);
    const persian = PERSIAN_DIGITS.indexOf(ch);
    if (arabic >= 0) out += String(arabic);
    else if (persian >= 0) out += String(persian);
    else if (ch >= "0" && ch <= "9") out += ch;
  }
  return out.slice(0, CODE_LENGTH);
}

export function generateRoomCode(random: () => number = Math.random): string {
  let code = String(1 + Math.floor(random() * 9));
  while (code.length < CODE_LENGTH) code += String(Math.floor(random() * 10));
  return code;
}

export type ScoreEvent = { playerId: string; points: number };

/** A player's score is only ever the sum of the points the host added: nothing is deducted. */
export function computeScores(playerIds: string[], events: ScoreEvent[]): Map<string, number> {
  const scores = new Map<string, number>();
  for (const id of playerIds) scores.set(id, 0);
  for (const event of events) {
    const current = scores.get(event.playerId);
    if (current !== undefined) scores.set(event.playerId, current + event.points);
  }
  return scores;
}

/** Highest score first; equal scores share a rank (1, 1, 3). */
export function rankPlayers<T extends { score: number }>(players: T[]): (T & { rank: number })[] {
  const sorted = players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => b.player.score - a.player.score || a.index - b.index);
  let rank = 0;
  let previous: number | null = null;
  return sorted.map(({ player }, position) => {
    if (previous === null || player.score !== previous) rank = position + 1;
    previous = player.score;
    return { ...player, rank };
  });
}

/** Rounds can't exceed the questions available in the chosen categories. */
export function maxRoundsFor(categoryIds: string[], counts: Record<string, number>): number {
  let total = 0;
  for (const id of categoryIds) total += counts[id] ?? 0;
  return Math.min(MAX_ROUNDS, total);
}

export const nameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH);
export const codeSchema = z.string().regex(/^\d{6}$/);
export const pointsSchema = z.number().int().min(1).max(MAX_POINTS);

export const credentialsSchema = z.object({
  code: codeSchema,
  playerId: z.uuid(),
  token: z.string().min(20).max(100),
});

export const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("settings"),
    totalRounds: z.number().int().min(1).max(MAX_ROUNDS),
    categoryIds: z.array(z.string().min(1).max(40)).min(1).max(30),
  }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("reveal") }),
  z.object({ type: z.literal("next"), round: z.number().int().min(1) }),
  z.object({ type: z.literal("award"), targetId: z.uuid(), points: pointsSchema }),
  z.object({ type: z.literal("undo"), eventId: z.uuid() }),
  z.object({ type: z.literal("remove"), targetId: z.uuid() }),
  z.object({ type: z.literal("again") }),
  z.object({ type: z.literal("leave") }),
]);

export type GameAction = z.infer<typeof actionSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;
export type RoomStatus = "lobby" | "playing" | "finished";
