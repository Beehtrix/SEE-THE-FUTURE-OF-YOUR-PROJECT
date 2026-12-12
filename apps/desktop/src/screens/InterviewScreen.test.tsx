import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { project } from "../test/fixtures";
import { InterviewScreen } from "./InterviewScreen";

function renderScreen(onSend: (message: string) => Promise<boolean>) {
  return render(
    <InterviewScreen
      project={project}
      session={null}
      pending={[]}
      roles={["interviewer"]}
      busy={false}
      error=""
      onSend={onSend}
      onResume={vi.fn()}
      onOpenSettings={vi.fn()}
    />,
  );
}

const composer = () => screen.getByRole("textbox", { name: /Votre message/ }) as HTMLTextAreaElement;

describe("InterviewScreen", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("restaure le message quand l'envoi échoue", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue(false);
    renderScreen(onSend);

    await user.type(composer(), "Mon idée de dépôt");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));

    expect(onSend).toHaveBeenCalledWith("Mon idée de dépôt");
    await waitFor(() => expect(composer().value).toBe("Mon idée de dépôt"));
    expect(screen.getByText(/n'a pas été envoyé/)).toBeInTheDocument();
  });

  it("vide le champ seulement après une réponse réussie", async () => {
    const user = userEvent.setup();
    let resolve: (value: boolean) => void = () => undefined;
    const onSend = vi.fn(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    const { unmount } = renderScreen(onSend);

    await user.type(composer(), "Bonjour");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    resolve(true);

    await waitFor(() => expect(composer().value).toBe(""));
    unmount();
    renderScreen(onSend);
    expect(composer().value).toBe("");
  });

  it("conserve le brouillon après un changement d'écran", async () => {
    const user = userEvent.setup();
    const { unmount } = renderScreen(vi.fn().mockResolvedValue(true));

    await user.type(composer(), "Brouillon en cours");
    unmount();
    renderScreen(vi.fn().mockResolvedValue(true));

    expect(composer().value).toBe("Brouillon en cours");
  });

  it("garde le message envoyé si l'écran est quitté pendant l'attente", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn(() => new Promise<boolean>(() => undefined));
    const { unmount } = renderScreen(onSend);

    await user.type(composer(), "Message en vol");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    unmount();
    renderScreen(onSend);

    expect(composer().value).toBe("Message en vol");
  });
});
