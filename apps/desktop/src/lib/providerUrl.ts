/** URL de base des fournisseurs dont l'adresse contient l'identifiant du compte (Cloudflare). */
export const ACCOUNT_PLACEHOLDER = "{account_id}";

const ACCOUNT_ID = /^[0-9a-f]{32}$/i;
const ACCOUNT_SEGMENT = /\/accounts\/([^/]+)\/ai(?:\/|$)/;

export function needsAccountId(template: string | null | undefined): boolean {
  return Boolean(template?.includes(ACCOUNT_PLACEHOLDER));
}

export function isAccountId(value: string): boolean {
  return ACCOUNT_ID.test(value.trim());
}

export function accountIdFromUrl(url: string | null | undefined): string {
  const match = url ? ACCOUNT_SEGMENT.exec(url) : null;
  return match && match[1] !== ACCOUNT_PLACEHOLDER ? match[1] : "";
}

export function urlWithAccountId(template: string, accountId: string): string {
  return template.replace(ACCOUNT_PLACEHOLDER, accountId.trim().toLowerCase());
}
