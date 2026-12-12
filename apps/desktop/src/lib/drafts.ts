/**
 * Brouillons de saisie par projet, conservés pour la session.
 *
 * Le brouillon survit à un changement d'écran et à un échec d'envoi : il
 * n'est effacé qu'après une réponse réussie de l'agent.
 */
const PREFIX = "seefuture.interviewDraft.";

function key(projectId: string): string {
  return `${PREFIX}${projectId}`;
}

export function readDraft(projectId: string): string {
  try {
    return window.sessionStorage.getItem(key(projectId)) ?? "";
  } catch {
    return "";
  }
}

export function writeDraft(projectId: string, text: string): void {
  try {
    if (text) {
      window.sessionStorage.setItem(key(projectId), text);
    } else {
      window.sessionStorage.removeItem(key(projectId));
    }
  } catch {
    /* stockage indisponible : le brouillon reste en mémoire */
  }
}

/** Efface le brouillon seulement s'il n'a pas changé depuis l'envoi. */
export function clearDraftIfUnchanged(projectId: string, sent: string): void {
  if (readDraft(projectId) === sent) writeDraft(projectId, "");
}

/** Remet le texte non envoyé devant ce que l'utilisateur a tapé entre-temps. */
export function mergeUnsent(unsent: string, current: string): string {
  const typed = current.trim();
  if (!typed || typed === unsent) return unsent;
  return `${unsent}\n\n${current}`;
}
