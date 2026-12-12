import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({ uiLog: vi.fn(() => Promise.resolve()) }));
vi.mock("../lib/ipc", () => ipc);

import { ErrorBoundary } from "./ErrorBoundary";

let shouldThrow = true;

function Fragile() {
  if (shouldThrow) throw new Error("rendu cassé avec sk-abcdefghijklmnop1234");
  return <p>Écran rétabli</p>;
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ipc.uiLog.mockClear();
  });

  it("remplace l'écran blanc par un message et journalise sans secret", () => {
    render(
      <ErrorBoundary scope="cockpit">
        <Fragile />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/erreur inattendue/);
    expect(ipc.uiLog).toHaveBeenCalledTimes(1);
    const [level, message] = ipc.uiLog.mock.calls[0] as unknown as [string, string];
    expect(level).toBe("error");
    expect(message).toContain("[cockpit]");
    expect(message).not.toContain("abcdefghijklmnop1234");
  });

  it("réaffiche l'écran et propose une sortie", async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    render(
      <ErrorBoundary scope="results" onLeave={onLeave} leaveLabel="Revenir aux projets">
        <Fragile />
      </ErrorBoundary>,
    );
    await user.click(screen.getByRole("button", { name: "Revenir aux projets" }));
    expect(onLeave).toHaveBeenCalled();

    shouldThrow = false;
    await user.click(screen.getByRole("button", { name: "Réafficher l'écran" }));
    expect(screen.getByText("Écran rétabli")).toBeInTheDocument();
  });
});
