// Each device keeps its own secret for a room; the game server checks it on every request.
export type Session = { playerId: string; token: string };

const key = (code: string) => `f15:room:${code}`;
const NAME_KEY = "f15:name";

export function loadSession(code: string): Session | null {
  try {
    const raw = window.localStorage.getItem(key(code));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "playerId" in parsed &&
      "token" in parsed &&
      typeof parsed.playerId === "string" &&
      typeof parsed.token === "string"
    ) {
      return { playerId: parsed.playerId, token: parsed.token };
    }
  } catch {
    // storage unavailable or corrupted: treat as not joined
  }
  return null;
}

export function saveSession(code: string, session: Session) {
  try {
    window.localStorage.setItem(key(code), JSON.stringify(session));
  } catch {
    // ignore: the player stays joined until the tab closes
  }
}

export function clearSession(code: string) {
  try {
    window.localStorage.removeItem(key(code));
  } catch {
    // ignore
  }
}

export function loadName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}
