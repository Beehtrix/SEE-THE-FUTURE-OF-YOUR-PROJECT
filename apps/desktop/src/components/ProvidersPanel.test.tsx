import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { project } from "../test/fixtures";
import { ProvidersPanel } from "./ProvidersPanel";

const TEMPLATE = "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1";
const ACCOUNT = "0123456789abcdef0123456789abcdef";

const ipc = vi.hoisted(() => ({
  createProject: vi.fn(),
  deleteProfile: vi.fn(),
  deleteProviderBudget: vi.fn(),
  deleteRole: vi.fn(),
  listProfiles: vi.fn(),
  listProjects: vi.fn(),
  listProviderModels: vi.fn(),
  listRoles: vi.fn(),
  providerBudget: vi.fn(),
  providerCatalog: vi.fn(),
  providerChat: vi.fn(),
  providerKeyStatus: vi.fn(),
  providerUsage: vi.fn(),
  saveProfile: vi.fn(),
  setProviderBudget: vi.fn(),
  setProviderKey: vi.fn(),
  setRole: vi.fn(),
  testProvider: vi.fn(),
}));
vi.mock("../lib/ipc", () => ipc);

beforeEach(() => {
  for (const mock of Object.values(ipc)) mock.mockReset();
  ipc.listProjects.mockResolvedValue({ projects: [project] });
  ipc.listProfiles.mockResolvedValue({ profiles: [] });
  ipc.listRoles.mockResolvedValue({ assignments: [] });
  ipc.providerUsage.mockResolvedValue({ entries: [], inputTokens: 0, outputTokens: 0, costMicros: 0 });
  ipc.providerBudget.mockResolvedValue({ projectId: project.id, limitMicros: 0, spentMicros: 0 });
  ipc.providerCatalog.mockResolvedValue({
    capabilitiesVersion: "2026.12.1",
    providers: [
      {
        id: "openai",
        label: "OpenAI",
        kind: "openai",
        baseUrl: "https://api.openai.com/v1",
        requiresKey: true,
        defaultModel: "gpt-4o-mini",
        capabilitiesVersion: "2026.12.1",
      },
      {
        id: "cloudflare",
        label: "Cloudflare Workers AI",
        kind: "cloudflare",
        baseUrl: TEMPLATE,
        requiresKey: true,
        defaultModel: "@cf/meta/llama-4-scout-17b-16e-instruct",
        capabilitiesVersion: "2026.12.1",
      },
    ],
  });
  ipc.setProviderKey.mockResolvedValue(undefined);
  ipc.saveProfile.mockResolvedValue({ profile: {} });
});

describe("ProvidersPanel — Cloudflare Workers AI", () => {
  it("demande l'Account ID au lieu de l'URL et construit l'adresse de l'API", async () => {
    const user = userEvent.setup();
    render(<ProvidersPanel disabled={false} onLog={vi.fn()} initialProjectId={project.id} />);

    const providerSelect = await screen.findByRole("combobox", { name: "Fournisseur" });
    await waitFor(() => expect(screen.getByRole("option", { name: "Cloudflare Workers AI" })).toBeInTheDocument());
    await user.selectOptions(providerSelect, "cloudflare");

    expect(screen.queryByRole("textbox", { name: "URL de base" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Modèle/ })).toHaveValue(
      "@cf/meta/llama-4-scout-17b-16e-instruct",
    );
    await user.type(screen.getByRole("textbox", { name: /^Nom/ }), "Cloudflare");
    await user.type(screen.getByLabelText(/Clé API/), "jeton-secret");

    await user.type(screen.getByRole("textbox", { name: /Account ID/ }), "mon-compte");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/Account ID requis/)).toBeInTheDocument();
    expect(ipc.saveProfile).not.toHaveBeenCalled();

    const accountField = screen.getByRole("textbox", { name: /Account ID/ });
    await user.clear(accountField);
    await user.type(accountField, ACCOUNT);
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(ipc.saveProfile).toHaveBeenCalledTimes(1));
    expect(ipc.saveProfile.mock.calls[0][0]).toMatchObject({
      provider: "cloudflare",
      baseUrl: `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/v1`,
    });
    expect(JSON.stringify(ipc.saveProfile.mock.calls[0][0])).not.toContain("jeton-secret");
  });
});
