import { describe, expect, it } from "vitest";

import { accountIdFromUrl, isAccountId, needsAccountId, urlWithAccountId } from "./providerUrl";

const TEMPLATE = "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1";
const ACCOUNT = "0123456789ABCDEF0123456789abcdef";

describe("URL de base avec Account ID", () => {
  it("reconnaît un modèle d'URL à compléter", () => {
    expect(needsAccountId(TEMPLATE)).toBe(true);
    expect(needsAccountId("https://api.openai.com/v1")).toBe(false);
    expect(needsAccountId(null)).toBe(false);
  });

  it("construit l'URL puis retrouve l'identifiant", () => {
    const url = urlWithAccountId(TEMPLATE, ` ${ACCOUNT} `);
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/v1",
    );
    expect(accountIdFromUrl(url)).toBe("0123456789abcdef0123456789abcdef");
    expect(accountIdFromUrl(TEMPLATE)).toBe("");
  });

  it("valide le format de l'identifiant", () => {
    expect(isAccountId(ACCOUNT)).toBe(true);
    expect(isAccountId("mon-compte")).toBe(false);
  });
});
