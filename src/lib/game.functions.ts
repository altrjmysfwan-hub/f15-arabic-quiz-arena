import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { actionSchema, codeSchema, credentialsSchema, nameSchema } from "./game-logic";
import { createRoom, getState, joinRoom, performAction, safe } from "./game.server";

export const createRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ name: nameSchema }).parse(d))
  .handler(async ({ data }) => safe(() => createRoom(data.name)));

export const joinRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, name: nameSchema }).parse(d))
  .handler(async ({ data }) => safe(() => joinRoom(data.code, data.name)));

export const getRoomStateFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        code: codeSchema,
        playerId: z.uuid().optional(),
        token: z.string().min(20).max(100).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => getState(data));

export const roomActionFn = createServerFn({ method: "POST" })
  .inputValidator((d) => credentialsSchema.extend({ action: actionSchema }).parse(d))
  .handler(async ({ data }) => {
    const { action, ...creds } = data;
    return safe(async () => (await performAction(creds, action)) ?? {});
  });
