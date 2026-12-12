import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Crown, LogOut } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { Finished } from "@/components/game/Finished";
import { Lobby } from "@/components/game/Lobby";
import { Playing } from "@/components/game/Playing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { roomKey, useRoomAction, useRoomQuery, useRoomRealtime, useSession } from "@/hooks/use-room";
import { MAX_NAME_LENGTH, normalizeCode } from "@/lib/game-logic";
import { joinRoomFn } from "@/lib/game.functions";
import { clearSession, loadName, saveName, saveSession, type Session } from "@/lib/session";

export const Route = createFileRoute("/room/$code")({
  head: ({ params }) => ({
    meta: [
      { title: `غرفة ${params.code} — F-15` },
      { name: "description", content: "انضم إلى غرفة المسابقات في F-15 والعب مع أصدقائك مباشرة." },
      { property: "og:title", content: "انضم إلى غرفتي في F-15" },
      { property: "og:description", content: "لعبة مسابقات جماعية مباشرة من الجوال." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RoomPage,
});

function Shell({ code, children, end }: { code: string; children: ReactNode; end?: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-3xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
          <Link to="/" aria-label="F-15 — الصفحة الرئيسية">
            <Logo className="text-3xl text-primary" />
          </Link>
          <p className="min-w-0 truncate text-sm text-muted-foreground">
            غرفة{" "}
            <span dir="ltr" className="font-display text-lg tracking-widest text-foreground">
              {code}
            </span>
          </p>
          <div className="shrink-0">{end}</div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-5 pb-12">{children}</main>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-3xl border bg-card p-7 text-center shadow-soft">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{text}</p>
      <Button asChild variant="wood" size="xl" className="mt-6 w-full">
        <Link to="/">الصفحة الرئيسية</Link>
      </Button>
    </div>
  );
}

function JoinForm({
  code,
  hostName,
  onJoined,
}: {
  code: string;
  hostName: string;
  onJoined: (session: Session) => void;
}) {
  const joinRoom = useServerFn(joinRoomFn);
  const [name, setName] = useState("");
  useEffect(() => setName(loadName()), []);

  const join = useMutation({
    mutationFn: async (playerName: string) => {
      const result = await joinRoom({ data: { code, name: playerName } }).catch(() => {
        throw new Error("تعذر الاتصال، تحقق من الإنترنت وحاول مرة أخرى");
      });
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result, playerName) => {
      saveName(playerName);
      const session = { playerId: result.playerId, token: result.token };
      saveSession(code, session);
      onJoined(session);
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("اكتب اسمك أولاً");
      return;
    }
    join.mutate(trimmed);
  };

  return (
    <form onSubmit={submit} className="mx-auto mt-6 max-w-md rounded-3xl border bg-card p-7 shadow-soft">
      <h1 className="text-2xl font-extrabold">انضم إلى الغرفة</h1>
      {hostName && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-muted-foreground">
          <Crown className="size-4" /> قائد الغرفة: {hostName}
        </p>
      )}
      <div className="mt-5 space-y-2">
        <Label htmlFor="room-join-name">اسمك</Label>
        <Input
          id="room-join-name"
          placeholder="مثال: سارة"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-12 rounded-xl text-base md:text-base"
        />
      </div>
      <Button type="submit" variant="wood" size="xl" className="mt-5 w-full" disabled={join.isPending}>
        {join.isPending ? "جارٍ الانضمام…" : "انضمام"}
      </Button>
    </form>
  );
}

function RoomPage() {
  const params = Route.useParams();
  const code = normalizeCode(params.code);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [session, setSession] = useSession(code);
  const query = useRoomQuery(code, session);
  const action = useRoomAction(code, session);
  const result = query.data;
  const state = result?.status === "ok" ? result.state : null;
  useRoomRealtime(code, state?.room.id ?? null);

  // The saved membership no longer matches a player (removed by the host): forget it.
  const stale = result?.status === "not_joined" && !!session && !query.isPlaceholderData;
  useEffect(() => {
    if (!stale) return;
    clearSession(code);
    setSession(null);
    toast.info("لم تعد عضواً في هذه الغرفة");
  }, [stale, code, setSession]);

  if (code.length !== 6 || result?.status === "not_found") {
    return (
      <Shell code={params.code}>
        <Message title="الغرفة غير موجودة" text="تأكد من رمز الغرفة أو اطلب من القائد مشاركته مجدداً." />
      </Shell>
    );
  }

  if (query.isError) {
    return (
      <Shell code={code}>
        <div className="mx-auto mt-10 max-w-md rounded-3xl border bg-card p-7 text-center shadow-soft">
          <h1 className="text-2xl font-extrabold">تعذر الاتصال بالغرفة</h1>
          <p className="mt-2 text-muted-foreground">تحقق من اتصالك بالإنترنت ثم حاول مرة أخرى.</p>
          <Button variant="wood" size="xl" className="mt-6 w-full" onClick={() => query.refetch()}>
            حاول مرة أخرى
          </Button>
        </div>
      </Shell>
    );
  }

  if (!result) {
    return (
      <Shell code={code}>
        <p className="py-20 text-center text-muted-foreground" role="status">
          جارٍ تحميل الغرفة…
        </p>
      </Shell>
    );
  }

  if (result.status === "not_joined") {
    if (result.roomStatus === "finished") {
      return (
        <Shell code={code}>
          <Message title="انتهت اللعبة" text="انتهت اللعبة في هذه الغرفة. يمكنك إنشاء غرفة جديدة." />
        </Shell>
      );
    }
    return (
      <Shell code={code}>
        <JoinForm
          code={code}
          hostName={result.hostName}
          onJoined={(next) => {
            setSession(next);
            void queryClient.invalidateQueries({ queryKey: roomKey(code) });
          }}
        />
      </Shell>
    );
  }

  const current = result.state;
  const leave = () => {
    if (current.me.isHost) {
      void navigate({ to: "/" });
      return;
    }
    action.mutate(
      { type: "leave" },
      {
        onSuccess: () => {
          clearSession(code);
          void navigate({ to: "/" });
        },
      },
    );
  };

  return (
    <Shell
      code={code}
      end={
        <div className="flex items-center gap-2">
          <span className="hidden max-w-32 truncate text-sm font-bold sm:inline">{current.me.name}</span>
          {current.me.isHost && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-2.5 py-1 text-xs font-bold text-gold-foreground">
              <Crown className="size-3.5" /> القائد
            </span>
          )}
          <Button variant="ghost" size="sm" className="h-10 rounded-xl px-2.5" onClick={leave}>
            <LogOut /> خروج
          </Button>
        </div>
      }
    >
      {current.room.status === "lobby" && <Lobby state={current} action={action} />}
      {current.room.status === "playing" && <Playing state={current} action={action} />}
      {current.room.status === "finished" && <Finished state={current} action={action} />}
    </Shell>
  );
}
