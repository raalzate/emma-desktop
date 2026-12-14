"use client";

/**
 * «Ask EMMA» como sección de Práctica (#394): el chat de apoyo (traducir,
 * explicar una palabra o un punto de gramática) a página completa. Es el
 * mismo de la burbuja flotante, así que acá la burbuja se apaga.
 */

import { useEmma } from "@/interface/emma-context";
import { PracticeRouteShell } from "@/components/practice/practice-route-shell";
import { TutorChatSection } from "@/components/practice/tutor-chat-panel";
import type { EmmaRuntime } from "@/interface/emma-runtime";

function AskEmmaContent({ runtime }: { runtime: EmmaRuntime }) {
  const { profile } = useEmma();
  if (!profile) return null;
  return <TutorChatSection ask={(q, history) => runtime.askTutor(q, profile.englishLevel, history)} />;
}

export default function AskEmmaPage() {
  return (
    <PracticeRouteShell title="Ask EMMA" tutorChat="none">
      {(runtime) => <AskEmmaContent runtime={runtime} />}
    </PracticeRouteShell>
  );
}
