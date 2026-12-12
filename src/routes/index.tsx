import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { DoorOpen, Plus, Smartphone, Trophy, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CODE_LENGTH, MAX_NAME_LENGTH, normalizeCode } from "@/lib/game-logic";
import { createRoomFn, joinRoomFn } from "@/lib/game.functions";
import { loadName, saveName, saveSession } from "@/lib/session";

const DESCRIPTION =
  "أنشئ غرفة، شارك الرمز مع أصدقائك، والعبوا المسابقات معاً مباشرة من جوالاتكم.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "F-15 — لعبة المسابقات الجماعية" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "F-15 — لعبة المسابقات الجماعية" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const CONNECTION_ERROR = "تعذر الاتصال، تحقق من الإنترنت وحاول مرة أخرى";

function Index() {
  const navigate = useNavigate();
  const createRoom = useServerFn(createRoomFn);
  const joinRoom = useServerFn(joinRoomFn);
  const [hostName, setHostName] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [code, setCode] = useState("");

  useEffect(() => {
    const saved = loadName();
    if (saved) {
      setHostName(saved);
      setPlayerName(saved);
    }
  }, []);

  const enter = (result: { code: string; playerId: string; token: string }, name: string) => {
    saveName(name);
    saveSession(result.code, { playerId: result.playerId, token: result.token });
    void navigate({ to: "/room/$code", params: { code: result.code } });
  };

  const create = useMutation({
    mutationFn: async (name: string) => {
      const result = await createRoom({ data: { name } }).catch(() => {
        throw new Error(CONNECTION_ERROR);
      });
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result, name) => enter(result, name),
    onError: (error) => toast.error(error.message),
  });

  const join = useMutation({
    mutationFn: async (input: { code: string; name: string }) => {
      const result = await joinRoom({ data: input }).catch(() => {
        throw new Error(CONNECTION_ERROR);
      });
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result, input) => enter(result, input.name),
    onError: (error) => toast.error(error.message),
  });

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    const name = hostName.trim();
    if (!name) {
      toast.error("اكتب اسمك أولاً");
      return;
    }
    create.mutate(name);
  };

  const submitJoin = (event: FormEvent) => {
    event.preventDefault();
    const name = playerName.trim();
    if (code.length !== CODE_LENGTH) {
      toast.error("رمز الغرفة مكوّن من 6 أرقام");
      return;
    }
    if (!name) {
      toast.error("اكتب اسمك أولاً");
      return;
    }
    join.mutate({ code, name });
  };

  return (
    <main className="min-h-screen bg-background">
      <section className="bg-wood px-5 pt-14 pb-28 text-center text-primary-foreground sm:pt-20 sm:pb-36">
        <p className="text-sm font-medium tracking-wide opacity-85 sm:text-base">
          لعبة المسابقات الجماعية
        </p>
        <h1 className="mt-2">
          <Logo className="text-[5.5rem] drop-shadow-[0_4px_0_var(--wood-dark)] sm:text-[8rem]" />
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed opacity-90 sm:text-lg">
          اجمع أصدقاءك في غرفة واحدة، والعبوا معاً مباشرة من جوالاتكم.
        </p>
      </section>

      <div className="mx-auto -mt-20 grid max-w-4xl gap-5 px-4 sm:-mt-24 md:grid-cols-2">
        <form
          onSubmit={submitJoin}
          className="rounded-3xl border bg-card p-6 shadow-soft sm:p-7"
          aria-labelledby="join-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary">
              <DoorOpen className="size-5" />
            </span>
            <div>
              <h2 id="join-title" className="text-xl font-extrabold">
                انضم إلى غرفة
              </h2>
              <p className="text-sm text-muted-foreground">أدخل الرمز الذي شاركه قائد الغرفة</p>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="join-code">رمز الغرفة</Label>
              <Input
                id="join-code"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(normalizeCode(e.target.value))}
                className="h-14 rounded-xl text-center font-display text-3xl tracking-[0.3em] placeholder:text-muted-foreground/40 md:text-3xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="join-name">اسمك</Label>
              <Input
                id="join-name"
                placeholder="مثال: سارة"
                maxLength={MAX_NAME_LENGTH}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="h-12 rounded-xl text-base md:text-base"
              />
            </div>
            <Button type="submit" variant="wood" size="xl" className="w-full" disabled={join.isPending}>
              {join.isPending ? "جارٍ الانضمام…" : "انضمام"}
            </Button>
          </div>
        </form>

        <form
          onSubmit={submitCreate}
          className="rounded-3xl border bg-card p-6 shadow-soft sm:p-7"
          aria-labelledby="create-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary">
              <Plus className="size-5" />
            </span>
            <div>
              <h2 id="create-title" className="text-xl font-extrabold">
                أنشئ غرفة جديدة
              </h2>
              <p className="text-sm text-muted-foreground">كن قائد اللعبة وتحكم بكل الإعدادات</p>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="host-name">اسم قائد الغرفة</Label>
              <Input
                id="host-name"
                placeholder="مثال: أحمد"
                maxLength={MAX_NAME_LENGTH}
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                className="h-12 rounded-xl text-base md:text-base"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              size="xl"
              className="w-full border-primary/40 text-primary"
              disabled={create.isPending}
            >
              {create.isPending ? "جارٍ إنشاء الغرفة…" : "إنشاء غرفة"}
            </Button>
            <p className="text-sm leading-relaxed text-muted-foreground">
              ستحصل على رمز خاص تشاركه مع أصدقائك، ثم تختار عدد الجولات والتصنيفات.
            </p>
          </div>
        </form>
      </div>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <h2 className="text-center text-2xl font-extrabold">كيف تلعب؟</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Users, title: "أنشئ غرفة", text: "شارك رمز الغرفة مع أصدقائك." },
            { icon: Smartphone, title: "انضموا من الجوال", text: "كل لاعب يدخل الرمز واسمه." },
            { icon: Trophy, title: "تنافسوا", text: "القائد يمنح النقاط لمن يجيب صحيحاً." },
          ].map((step, index) => (
            <li key={step.title} className="flex items-start gap-3 rounded-2xl bg-secondary/70 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-xs">
                <step.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-bold">
                  {index + 1}. {step.title}
                </h3>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
