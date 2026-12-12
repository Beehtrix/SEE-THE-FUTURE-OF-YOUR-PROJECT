import type {
  AgentPendingPermission,
  AgentSession,
  Project,
  RoleName,
} from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  InlineAlert,
  TextareaField,
} from "@see/ui";
import { useEffect, useMemo, useRef, useState } from "react";

interface Props {
  project: Project;
  session: AgentSession | null;
  pending: AgentPendingPermission[];
  roles: RoleName[];
  busy: boolean;
  error: string;
  onSend: (message: string) => Promise<void>;
  onResume: (approval: { tool: string; callId: string; decision: "allow" | "deny" | "always" }) => Promise<void>;
  onOpenSettings: () => void;
}

const STATE_LABELS: Record<string, string> = {
  idea: "Idée",
  interviewing: "Entretien",
  brief_draft: "Brief en cours",
  brief_validated: "Brief validé",
  hypotheses_set: "Hypothèses prêtes",
  simulating: "Simulation",
  results_ready: "Résultats prêts",
  narrating: "Narration",
  done: "Terminé",
};

const ROLE_LABELS: Record<RoleName, string> = {
  interviewer: "Intervieweur",
  modeler: "Modélisateur",
  narrator: "Narrateur",
  delegate: "Délégué",
  coder: "Codeur",
};

// Une ligne d'attente par étape : le texte doit dire ce que l'agent fait
// maintenant, pas la même phrase à chaque tour (#10).
const THINKING_LABELS: Record<string, string> = {
  idea: "L'agent lit votre idée et prépare la première question…",
  interviewing: "L'intervieweur prépare la question suivante…",
  brief_draft: "L'agent met à jour le brief avec vos réponses…",
  brief_validated: "L'agent relit le brief validé avant de continuer…",
  hypotheses_set: "L'agent prépare les hypothèses de simulation…",
  simulating: "La simulation tourne, les résultats arrivent…",
  results_ready: "L'agent prépare la lecture des résultats…",
  narrating: "L'agent rédige la narration des résultats…",
  done: "L'agent termine le parcours…",
};

const THINKING_FALLBACK = "L'agent réfléchit et valide les outils…";

/**
 * Clés stables des messages : le rôle et le texte, plus un compteur pour les
 * doublons. Une clé basée sur l'index change de sens dès qu'un message est
 * inséré ou retiré, et React réutilise alors le mauvais noeud (#10).
 */
export function messageKeys(messages: { role: string; content: string }[]): string[] {
  const seen = new Map<string, number>();
  return messages.map((message) => {
    const base = `${message.role}:${message.content}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}#${count}`;
  });
}

const SUGGESTIONS = [
  "Je veux ouvrir un dépôt de boissons à Abidjan avec 500 000 FCFA.",
  "Mon idée : vendre des repas préparés près des bureaux.",
  "Je veux tester un petit élevage de poulets de chair.",
];

export function InterviewScreen({
  project,
  session,
  pending,
  roles,
  busy,
  error,
  onSend,
  onResume,
  onOpenSettings,
}: Props) {
  const [draft, setDraft] = useState("");
  const [queued, setQueued] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messages = useMemo(
    () =>
      (session?.thread ?? []).filter(
        (message) =>
          (message.role === "user" || message.role === "assistant") && message.content.trim(),
      ),
    [session],
  );

  const keys = useMemo(() => messageKeys(messages), [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, queued, pending.length]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setQueued(text);
    try {
      await onSend(text);
    } finally {
      setQueued(null);
    }
  };

  const hasRole = roles.includes(session?.role ?? "interviewer");

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">Entretien guidé</p>
          <h1>{project.name}</h1>
          <p className="ui-muted">
            Décrivez votre idée. L'agent pose les questions manquantes et prépare le brief.
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone="accent">{STATE_LABELS[session?.state ?? "idea"] ?? session?.state}</Badge>
          <Badge>{ROLE_LABELS[session?.role ?? "interviewer"]}</Badge>
        </div>
      </div>

      {!hasRole ? (
        <InlineAlert tone="warn" title="Aucun fournisseur associé">
          Configurez un profil et assignez-le au rôle d'intervieweur dans les réglages.{" "}
          <Button variant="ghost" size="small" onClick={onOpenSettings}>
            Ouvrir les réglages
          </Button>
        </InlineAlert>
      ) : null}

      {error ? <InlineAlert tone="danger" title="Action impossible">{error}</InlineAlert> : null}

      <Card className="chat-card">
        <CardHeader
          eyebrow="Conversation"
          title="Votre entretien"
          description="Les réponses restent stockées dans ce projet, sur cet appareil."
        />
        <div className="chat-thread" role="log" aria-live="polite">
          {messages.length === 0 && !queued ? (
            <EmptyState
              title="Commencez par votre idée"
              description="Pas besoin d'un business plan. Une phrase suffit pour démarrer."
              action={
                <div className="suggestion-list">
                  {SUGGESTIONS.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="secondary"
                      size="small"
                      onClick={() => setDraft(suggestion)}
                      disabled={busy}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              }
            />
          ) : null}
          {messages.map((message, index) => (
            <div
              key={keys[index]}
              className={message.role === "user" ? "chat-message chat-message--user" : "chat-message"}
            >
              <span className="chat-message__role">
                {message.role === "user" ? "Vous" : ROLE_LABELS[session?.role ?? "interviewer"]}
              </span>
              <p>{message.content}</p>
            </div>
          ))}
          {queued ? (
            <div className="chat-message chat-message--user">
              <span className="chat-message__role">Vous</span>
              <p>{queued}</p>
            </div>
          ) : null}
          {busy ? (
            <div className="chat-message chat-message--thinking">
              <span className="chat-message__role">Agent</span>
              <p>{THINKING_LABELS[session?.state ?? ""] ?? THINKING_FALLBACK}</p>
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        {pending.length > 0 ? (
          <div className="permission-stack">
            {pending.map((permission, index) => (
              <div className="permission-card" key={permission.callId}>
                <div>
                  <strong>Permission requise : {permission.tool}</strong>
                  <p>{permission.reason}</p>
                  <span className="ui-muted">
                    Demande {index + 1} sur {pending.length}
                  </span>
                </div>
                <div className="ui-actions">
                  <Button
                    size="small"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "allow" })
                    }
                    disabled={busy}
                  >
                    Autoriser
                  </Button>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "always" })
                    }
                    disabled={busy}
                  >
                    Toujours autoriser
                  </Button>
                  <Button
                    size="small"
                    variant="danger"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "deny" })
                    }
                    disabled={busy}
                  >
                    Refuser
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="composer">
          <TextareaField
            label="Votre message"
            value={draft}
            onChange={setDraft}
            rows={3}
            placeholder="Décrivez votre idée, vos clients, vos contraintes…"
            hint="Entrée envoie, Maj+Entrée ajoute une ligne."
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              event.preventDefault();
              void send();
            }}
          />
          <Button onClick={send} disabled={busy || !draft.trim() || pending.length > 0}>
            Envoyer
          </Button>
        </div>
        <p className="ui-muted">
          L'agent ne calcule aucun chiffre : il prépare le brief et appelle le moteur quand vous le
          validez.
        </p>
      </Card>
    </div>
  );
}
