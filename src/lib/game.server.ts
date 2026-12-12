import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import {
  MAX_PLAYERS,
  computeScores,
  generateRoomCode,
  maxRoundsFor,
  type Credentials,
  type GameAction,
  type RoomStatus,
} from "./game-logic";

/** A failure the player should read; anything else is logged and shown as a generic message. */
export class GameError extends Error {}

export async function safe<T extends object>(
  work: () => Promise<T>,
): Promise<({ ok: true } & T) | { ok: false; error: string }> {
  try {
    return { ok: true, ...(await work()) };
  } catch (error) {
    if (error instanceof GameError) return { ok: false, error: error.message };
    console.error("[game]", error);
    return { ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى" };
  }
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function asStatus(value: string): RoomStatus {
  return value === "playing" || value === "finished" ? value : "lobby";
}

async function findRoom(code: string) {
  const { data, error } = await db.from("rooms").select("*").eq("code", code).maybeSingle();
  if (error) throw error;
  return data;
}

async function authorize(creds: Credentials) {
  const room = await findRoom(creds.code);
  if (!room) throw new GameError("الغرفة غير موجودة");
  const { data: player, error } = await db
    .from("players")
    .select("*")
    .eq("id", creds.playerId)
    .eq("room_id", room.id)
    .maybeSingle();
  if (error) throw error;
  if (!player || player.token_hash !== (await sha256Hex(creds.token))) {
    throw new GameError("لم تعد عضواً في هذه الغرفة");
  }
  return { room, player };
}

async function questionCounts(): Promise<Record<string, number>> {
  const { data, error } = await db.from("questions").select("category_id");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data) counts[row.category_id] = (counts[row.category_id] ?? 0) + 1;
  return counts;
}

async function pickQuestion(roomId: string, categoryIds: string[]): Promise<string | null> {
  const [used, pool] = await Promise.all([
    db.from("room_questions").select("question_id").eq("room_id", roomId),
    db.from("questions").select("id").in("category_id", categoryIds),
  ]);
  if (used.error) throw used.error;
  if (pool.error) throw pool.error;
  const usedIds = new Set(used.data.map((row) => row.question_id));
  const candidates = pool.data.filter((row) => !usedIds.has(row.id));
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  return picked ? picked.id : null;
}

export async function createRoom(hostName: string) {
  const { data: categories, error: catError } = await db.from("categories").select("id");
  if (catError) throw catError;
  const token = newToken();
  const tokenHash = await sha256Hex(token);

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const { data: room, error } = await db
      .from("rooms")
      .insert({ code, category_ids: categories.map((c) => c.id), total_rounds: 10 })
      .select("id, code")
      .single();
    if (error) {
      if (error.code === "23505") continue; // code already taken, try another
      throw error;
    }
    const { data: player, error: playerError } = await db
      .from("players")
      .insert({ room_id: room.id, name: hostName, is_host: true, token_hash: tokenHash })
      .select("id")
      .single();
    if (playerError) throw playerError;
    return { code: room.code, playerId: player.id, token };
  }
  throw new GameError("تعذر إنشاء الغرفة، حاول مرة أخرى");
}

export async function joinRoom(code: string, name: string) {
  const room = await findRoom(code);
  if (!room) throw new GameError("لا توجد غرفة بهذا الرمز");
  if (room.status === "finished") throw new GameError("انتهت اللعبة في هذه الغرفة");
  const { data: players, error } = await db.from("players").select("name").eq("room_id", room.id);
  if (error) throw error;
  if (players.length >= MAX_PLAYERS + 1) throw new GameError("الغرفة ممتلئة");
  if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new GameError("هذا الاسم مستخدم في الغرفة، اختر اسماً آخر");
  }
  const token = newToken();
  const { data: player, error: insertError } = await db
    .from("players")
    .insert({ room_id: room.id, name, token_hash: await sha256Hex(token) })
    .select("id")
    .single();
  if (insertError) throw insertError;
  return { code: room.code, playerId: player.id, token };
}

export async function getState(input: {
  code: string;
  playerId?: string | undefined;
  token?: string | undefined;
}) {
  const room = await findRoom(input.code);
  if (!room) return { status: "not_found" as const };

  const { data: players, error } = await db
    .from("players")
    .select("id, name, is_host, token_hash")
    .eq("room_id", room.id)
    .order("created_at");
  if (error) throw error;

  const status = asStatus(room.status);
  const host = players.find((p) => p.is_host);
  const me = players.find((p) => p.id === input.playerId);
  const valid = me && input.token ? me.token_hash === (await sha256Hex(input.token)) : false;
  if (!me || !valid) {
    return { status: "not_joined" as const, roomStatus: status, hostName: host?.name ?? "" };
  }

  const [events, categories, counts, question] = await Promise.all([
    db
      .from("score_events")
      .select("id, player_id, points, round")
      .eq("room_id", room.id)
      .order("created_at"),
    db.from("categories").select("id, name, emoji").order("sort_order"),
    status === "lobby" ? questionCounts() : Promise.resolve<Record<string, number>>({}),
    room.current_question_id
      ? db
          .from("questions")
          .select("question_text, answer_text, category_id")
          .eq("id", room.current_question_id)
          .maybeSingle()
      : Promise.resolve(null),
  ]);
  if (events.error) throw events.error;
  if (categories.error) throw categories.error;
  if (question?.error) throw question.error;

  const scores = computeScores(
    players.map((p) => p.id),
    events.data.map((e) => ({ playerId: e.player_id, points: e.points })),
  );
  const q = question?.data ?? null;
  const category = q ? categories.data.find((c) => c.id === q.category_id) : undefined;
  // The answer leaves the server only for the host, or for everyone once the host reveals it.
  const showAnswer = me.is_host || room.answer_revealed || status === "finished";

  return {
    status: "ok" as const,
    state: {
      room: {
        id: room.id,
        code: room.code,
        status,
        totalRounds: room.total_rounds,
        categoryIds: room.category_ids,
        currentRound: room.current_round,
        answerRevealed: room.answer_revealed,
      },
      me: { id: me.id, name: me.name, isHost: me.is_host },
      hostName: host?.name ?? "",
      players: players
        .filter((p) => !p.is_host)
        .map((p) => ({ id: p.id, name: p.name, score: scores.get(p.id) ?? 0 })),
      categories: categories.data.map((c) => ({
        id: c.id,
        name: c.name,
        emoji: c.emoji,
        count: counts[c.id] ?? 0,
      })),
      question:
        q && status === "playing"
          ? {
              text: q.question_text,
              categoryName: category?.name ?? "",
              categoryEmoji: category?.emoji ?? "",
              answer: showAnswer ? q.answer_text : null,
            }
          : null,
      awards: events.data
        .filter((e) => e.round === room.current_round)
        .map((e) => ({ id: e.id, playerId: e.player_id, points: e.points })),
    },
  };
}

export async function performAction(creds: Credentials, action: GameAction) {
  const { room, player } = await authorize(creds);

  if (action.type === "leave") {
    if (player.is_host) throw new GameError("قائد الغرفة لا يمكنه مغادرتها");
    const { error } = await db.from("players").delete().eq("id", player.id);
    if (error) throw error;
    return {};
  }

  if (!player.is_host) throw new GameError("هذا الإجراء لقائد الغرفة فقط");

  switch (action.type) {
    case "settings": {
      if (room.status !== "lobby") throw new GameError("لا يمكن تغيير الإعدادات بعد بدء اللعبة");
      const counts = await questionCounts();
      const categoryIds = [...new Set(action.categoryIds)].filter((id) => (counts[id] ?? 0) > 0);
      if (categoryIds.length === 0) throw new GameError("اختر تصنيفاً واحداً على الأقل");
      const totalRounds = Math.min(action.totalRounds, maxRoundsFor(categoryIds, counts));
      const { error } = await db
        .from("rooms")
        .update({ category_ids: categoryIds, total_rounds: totalRounds })
        .eq("id", room.id);
      if (error) throw error;
      return {};
    }
    case "start": {
      if (room.status !== "lobby") throw new GameError("اللعبة بدأت بالفعل");
      const { count, error: countError } = await db
        .from("players")
        .select("id", { count: "exact", head: true })
        .eq("room_id", room.id)
        .eq("is_host", false);
      if (countError) throw countError;
      if (!count) throw new GameError("انتظر انضمام لاعب واحد على الأقل");
      const cleared = await Promise.all([
        db.from("room_questions").delete().eq("room_id", room.id),
        db.from("score_events").delete().eq("room_id", room.id),
      ]);
      for (const result of cleared) if (result.error) throw result.error;
      const questionId = await pickQuestion(room.id, room.category_ids);
      if (!questionId) throw new GameError("لا توجد أسئلة في التصنيفات المختارة");
      const { error: usedError } = await db
        .from("room_questions")
        .insert({ room_id: room.id, question_id: questionId, round: 1 });
      if (usedError) throw usedError;
      const { error } = await db
        .from("rooms")
        .update({
          status: "playing",
          current_round: 1,
          current_question_id: questionId,
          answer_revealed: false,
        })
        .eq("id", room.id)
        .eq("status", "lobby");
      if (error) throw error;
      return {};
    }
    case "reveal": {
      if (room.status !== "playing") throw new GameError("اللعبة ليست جارية");
      const { error } = await db.from("rooms").update({ answer_revealed: true }).eq("id", room.id);
      if (error) throw error;
      return {};
    }
    case "next": {
      if (room.status !== "playing") throw new GameError("اللعبة ليست جارية");
      if (action.round !== room.current_round) return {}; // a double tap: already advanced
      const questionId =
        room.current_round >= room.total_rounds
          ? null
          : await pickQuestion(room.id, room.category_ids);
      if (!questionId) {
        const { error } = await db
          .from("rooms")
          .update({ status: "finished" })
          .eq("id", room.id)
          .eq("current_round", room.current_round);
        if (error) throw error;
        return {};
      }
      const round = room.current_round + 1;
      const { error: usedError } = await db
        .from("room_questions")
        .insert({ room_id: room.id, question_id: questionId, round });
      if (usedError) throw usedError;
      const { error } = await db
        .from("rooms")
        .update({ current_round: round, current_question_id: questionId, answer_revealed: false })
        .eq("id", room.id)
        .eq("current_round", room.current_round);
      if (error) throw error;
      return {};
    }
    case "award": {
      if (room.status !== "playing") throw new GameError("اللعبة ليست جارية");
      const { data: target, error: targetError } = await db
        .from("players")
        .select("id, is_host")
        .eq("id", action.targetId)
        .eq("room_id", room.id)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.is_host) throw new GameError("اللاعب غير موجود في الغرفة");
      const { error } = await db.from("score_events").insert({
        room_id: room.id,
        player_id: target.id,
        round: room.current_round,
        points: action.points,
      });
      if (error) throw error;
      return {};
    }
    case "undo": {
      const { error } = await db
        .from("score_events")
        .delete()
        .eq("id", action.eventId)
        .eq("room_id", room.id);
      if (error) throw error;
      return {};
    }
    case "remove": {
      const { error } = await db
        .from("players")
        .delete()
        .eq("id", action.targetId)
        .eq("room_id", room.id)
        .eq("is_host", false);
      if (error) throw error;
      return {};
    }
    case "again": {
      if (room.status !== "finished") throw new GameError("اللعبة لم تنتهِ بعد");
      const cleared = await Promise.all([
        db.from("room_questions").delete().eq("room_id", room.id),
        db.from("score_events").delete().eq("room_id", room.id),
      ]);
      for (const result of cleared) if (result.error) throw result.error;
      const { error } = await db
        .from("rooms")
        .update({
          status: "lobby",
          current_round: 0,
          current_question_id: null,
          answer_revealed: false,
        })
        .eq("id", room.id);
      if (error) throw error;
      return {};
    }
  }
}
