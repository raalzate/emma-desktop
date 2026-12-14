"use client";

/**
 * Chat flotante con EMMA en la práctica (#357, T8): abajo a la derecha, para
 * pedirle que traduzca o explique algo sin salir del ejercicio. La
 * conversación en sí vive en `tutor-chat-panel`, que comparte con la sección
 * «Ask EMMA» (#394); acá sólo están la burbuja y el marco.
 */

import { useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TutorChatPanel, useTutorChat, type AskTutor } from "./tutor-chat-panel";

interface Props {
  ask: AskTutor;
  /** Sólo para pruebas: arranca abierto. */
  initialOpen?: boolean;
}

export function FloatingTutorChat({ ask, initialOpen = false }: Props) {
  const [open, setOpen] = useState(initialOpen);
  const chat = useTutorChat(ask);

  if (!open) {
    return (
      <Button
        className="fixed bottom-6 right-6 z-40 h-12 w-12 rounded-full shadow-lg"
        size="icon"
        aria-label="Ask EMMA"
        title="Pregúntale a EMMA: que te traduzca o te explique algo"
        onClick={() => setOpen(true)}
      >
        <MessageCircle className="h-5 w-5" />
      </Button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-40 flex h-[28rem] w-[22rem] flex-col rounded-bubble border border-border bg-card shadow-xl">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <p className="font-semibold">Ask EMMA</p>
        <Button size="icon" variant="ghost" className="h-7 w-7" title="Cierra el chat con EMMA" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <TutorChatPanel chat={chat} />
    </div>
  );
}
