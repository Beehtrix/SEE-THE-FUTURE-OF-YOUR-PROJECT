import type { AgentPendingPermission, AgentSession, ChatMessageInput } from "@see/protocol";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { project } from "../test/fixtures";
import { InterviewScreen, messageKeys } from "./InterviewScreen";

// jsdom n'implémente pas scrollIntoView ; l'écran s'en sert pour suivre le fil.
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function makeSession(overrides: Partial<AgentSession> = {}): AgentSession {
  return {
    id: "session-1",
    projectId: project.id,
    state: "interviewing",
    role: "interviewer",
    thread: [],
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

function renderScreen(overrides: {
  session?: AgentSession | null;
  pending?: AgentPendingPermission[];
  busy?: boolean;
  onSend?: (message: string) => Promise<void>;
} = {}) {
  return render(
    <InterviewScreen
      project={project}
      session={overrides.session ?? makeSession()}
      pending={overrides.pending ?? []}
      roles={["interviewer"]}
      busy={overrides.busy ?? false}
      error=""
      onSend={overrides.onSend ?? vi.fn(async () => undefined)}
      onResume={vi.fn(async () => undefined)}
      onOpenSettings={vi.fn()}
    />,
  );
}

const permission: AgentPendingPermission = {
  tool: "storage.write",
  callId: "toolu_01ABCdefGHIjkl",
  decision: "ask",
  reason: "L'agent veut enregistrer le brief.",
};

describe("InterviewScreen composer (#10)", () => {
  it("sends with Enter and keeps Shift+Enter for a line break", async () => {
    const onSend = vi.fn(async () => undefined);
    const user = userEvent.setup();
    renderScreen({ onSend });

    const composer = screen.getByRole("textbox");
    await user.click(composer);
    await user.type(composer, "Dépôt de boissons{Enter}");

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith("Dépôt de boissons");
    expect(composer).toHaveValue("");
  });

  it("writes a newline with Shift+Enter without sending", async () => {
    const onSend = vi.fn(async () => undefined);
    const user = userEvent.setup();
    renderScreen({ onSend });

    const composer = screen.getByRole("textbox");
    await user.click(composer);
    await user.type(composer, "Ligne 1{Shift>}{Enter}{/Shift}Ligne 2");

    expect(onSend).not.toHaveBeenCalled();
    expect(composer).toHaveValue("Ligne 1\nLigne 2");
  });
});

describe("InterviewScreen permission cards (#10)", () => {
  it("does not show the technical callId to the user", () => {
    renderScreen({ pending: [permission] });

    expect(screen.getByText(/storage\.write/)).toBeInTheDocument();
    expect(screen.getByText("L'agent veut enregistrer le brief.")).toBeInTheDocument();
    expect(screen.queryByText(/toolu_01ABCdefGHIjkl/)).toBeNull();
    expect(screen.queryByText(/^Appel /)).toBeNull();
  });
});

describe("InterviewScreen waiting line (#10)", () => {
  const waitingLine = (): string => {
    const line = document.querySelector(".chat-message--thinking p");
    return line?.textContent ?? "";
  };

  it("names the step the agent is on instead of one static sentence", () => {
    const { unmount } = renderScreen({ busy: true, session: makeSession({ state: "interviewing" }) });
    const interviewing = waitingLine();
    unmount();

    renderScreen({ busy: true, session: makeSession({ state: "brief_draft" }) });
    const brief = waitingLine();

    expect(interviewing).toContain("question");
    expect(brief).toContain("brief");
    expect(interviewing).not.toBe(brief);
  });
});

describe("messageKeys (#10)", () => {
  const thread: ChatMessageInput[] = [
    { role: "user", content: "Bonjour" },
    { role: "assistant", content: "Quel est votre budget ?" },
  ];

  it("keeps the keys of the messages already on screen when one is appended", () => {
    const before = messageKeys(thread);
    const after = messageKeys([...thread, { role: "user", content: "500 000 FCFA" }]);

    expect(after.slice(0, before.length)).toEqual(before);
  });

  it("gives two identical messages distinct keys, unlike an index", () => {
    const keys = messageKeys([
      { role: "user", content: "oui" },
      { role: "user", content: "oui" },
    ]);

    expect(new Set(keys).size).toBe(2);
  });

  it("gives a message the same key whatever its position", () => {
    const straight = messageKeys(thread);
    const swapped = messageKeys([thread[1], thread[0]]);

    expect(swapped[1]).toBe(straight[0]);
    expect(swapped[0]).toBe(straight[1]);
  });
});
