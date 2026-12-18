import { describe, expect, it } from "vitest";

import { IpcError, SHELL_ERROR, toIpcError } from "./errors";

describe("toIpcError", () => {
  it("traduit un refus de clé en message lisible avec accès aux réglages", () => {
    const error = toIpcError({
      code: -32003,
      message: "HTTP 401 invalid x-api-key",
      data: { code: "auth_error", retryable: false },
    });
    expect(error).toBeInstanceOf(IpcError);
    expect(error.message).toMatch(/refusé la clé API/);
    expect(error.action).toBe("settings");
    expect(error.detail).toBe("HTTP 401 invalid x-api-key");
  });

  it("indique le délai d'attente d'une limite de débit", () => {
    const error = toIpcError({
      code: -32003,
      message: "429",
      data: { code: "rate_limit", retryable: true, retryAfter: 12.2 },
    });
    expect(error.message).toContain("13 s");
    expect(error.action).toBe("retry");
  });

  it("explique un timeout du shell sans jargon", () => {
    const error = toIpcError({
      code: SHELL_ERROR,
      message: "timeout en attendant la réponse à « agent.turn »",
      data: { code: "timeout" },
    });
    expect(error.message).not.toContain("agent.turn");
    expect(error.message).toMatch(/saisie est conservée/);
  });

  it("reconnaît le budget dépassé par son code JSON-RPC", () => {
    const error = toIpcError({ code: -32004, message: "budget", data: { limitMicros: 1 } });
    expect(error.action).toBe("settings");
    expect(error.message).toMatch(/budget IA/);
  });

  it("masque les erreurs internes derrière un renvoi au journal", () => {
    const error = toIpcError({ code: -32603, message: "internal error in agent.turn" });
    expect(error.message).toMatch(/journal/);
    expect(error.detail).toBe("internal error in agent.turn");
  });

  it("garde le message métier quand aucune traduction ne s'applique", () => {
    const error = toIpcError({ code: -32001, message: "projet introuvable" });
    expect(error.message).toBe("projet introuvable");
  });

  it("accepte encore une chaîne ou une Error", () => {
    expect(toIpcError("Error: panne").message).toBe("panne");
    expect(toIpcError(new Error("boom")).message).toBe("boom");
  });
});

describe("annulation", () => {
  it("présente l'annulation comme une information, sans action", () => {
    const error = toIpcError({
      code: -32005,
      message: "réponse annulée à votre demande",
      data: { code: "cancelled" },
    });
    expect(error.kind).toBe("cancelled");
    expect(error.message).toBe("Réponse annulée.");
    expect(error.action).toBeNull();
  });
});

describe("fournisseurs cloud", () => {
  it("explique un quota gratuit épuisé et renvoie vers les réglages", () => {
    const error = toIpcError({
      code: -32003,
      message: "quota gratuit quotidien du fournisseur épuisé",
      data: { code: "quota_exceeded", provider: "cloudflare", retryable: false },
    });
    expect(error.message).toMatch(/quota gratuit du jour/);
    expect(error.action).toBe("settings");
  });

  it("renvoie vers les réglages quand l'Account ID Cloudflare manque", () => {
    const error = toIpcError({
      code: -32003,
      message: "Account ID Cloudflare manquant : renseignez-le dans le profil fournisseur",
      data: { code: "invalid_request", field: "accountId", retryable: false },
    });
    expect(error.message).toMatch(/Account ID Cloudflare manquant/);
    expect(error.action).toBe("settings");
  });
});
