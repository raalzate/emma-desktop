"use client";

/**
 * El chat de apoyo con EMMA (#357, T8), sin su envoltorio: la conversación y
 * el formulario. Lo usan la burbuja flotante de la práctica y la sección
 * «Ask EMMA» (#394). Sólo presentación: la pregunta viaja por `ask` (caso de
 * uso askTutor). Con «Read replies aloud» también lee cada respuesta.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useKaraoke } from "@/components/chat/use-karaoke";
import { SpeakButton } from "@/components/chat/speak-button";
import { EMMA_VOICE } from "@/domain/tts/kokoro-voice";
import type { TutorTurn } from "@/domain/tutor/tutor-chat";

export type AskTutor = (question: string, history: TutorTurn[]) => Promise<string | null>;

/** Una respuesta de Emma; si la lectura en voz alta está activa, suena sola al llegar. */
function TutorReply({ text, autoPlay }: { text: string; autoPlay: boolean }) {
  const karaoke = useKaraoke(text, "feminine", EMMA_VOICE);
  const played = useRef(false);
  useEffect(() => {
    if (!autoPlay || played.current || !karaoke.available) return;
    played.current = true;
    void karaoke.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, karaoke.available]);
  return (
    <div className="flex items-start gap-1">
      <p className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-sm">{text}</p>
      <SpeakButton text={text} />
    </div>
  );
}

/** Estado de la conversación: vive fuera del panel para sobrevivir a que la burbuja se cierre. */
export function useTutorChat(ask: AskTutor) {
  const [turns, setTurns] = useState<TutorTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [readAloud, setReadAloud] = useState(false);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    const history = turns;
    setTurns([...history, { role: "user", content: question }]);
    setDraft("");
    setBusy(true);
    const reply = await ask(question, history);
    setBusy(false);
    if (reply) setTurns((t) => [...t, { role: "assistant", content: reply }]);
  }

  return { turns, draft, setDraft, busy, readAloud, setReadAloud, send };
}

export function TutorChatPanel({ chat }: { chat: ReturnType<typeof useTutorChat> }) {
  const { turns, draft, setDraft, busy, readAloud, setReadAloud, send } = chat;
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, busy]);

  return (
    <>
      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {turns.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Ask EMMA to translate or explain anything from your practice — a word, a sentence, a grammar point.
          </p>
        )}
        {turns.map((t, i) =>
          t.role === "user" ? (
            <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
              {t.content}
            </p>
          ) : (
            <TutorReply key={i} text={t.content} autoPlay={readAloud && i === turns.length - 1} />
          ),
        )}
        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> EMMA is thinking…
          </p>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="space-y-2 border-t p-3">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) void send(e);
          }}
          placeholder="Ask EMMA to translate or explain…"
          rows={2}
          maxLength={800}
          className="resize-none text-sm"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="tutor-read-aloud"
              checked={readAloud}
              onCheckedChange={(v) => setReadAloud(v === true)}
              title="Además del texto, EMMA lee cada respuesta en voz alta"
            />
            <Label htmlFor="tutor-read-aloud" className="text-xs">
              Read replies aloud
            </Label>
          </div>
          <Button type="submit" size="sm" className="gap-1" disabled={busy || !draft.trim()} title="Envía tu pregunta a EMMA">
            <Send className="h-4 w-4" /> Send
          </Button>
        </div>
      </form>
    </>
  );
}

/** «Ask EMMA» a página completa (#394): el mismo chat, con el alto de la ventana. */
export function TutorChatSection({ ask }: { ask: AskTutor }) {
  const chat = useTutorChat(ask);
  return (
    <section
      aria-label="Ask EMMA"
      className="mx-auto flex h-[calc(100vh-13rem)] min-h-[22rem] w-full max-w-3xl flex-col rounded-bubble border border-border bg-card"
    >
      <TutorChatPanel chat={chat} />
    </section>
  );
}
