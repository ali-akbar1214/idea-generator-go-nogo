import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { resetMockStore } from "../../../mocks/scenarios";
import { server } from "../../../mocks/server";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { ChallengeControl } from "../ChallengeControl";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  resetMockStore();
});
afterAll(() => server.close());

describe("ChallengeControl", () => {
  it("shows checking state and renders Removed with struck-through claim and returned delta", async () => {
    const user = userEvent.setup();
    const claim = "General PR checklist bots are crowded.";

    renderWithProviders(
      <ChallengeControl
        ideaId="idea_worked_example"
        claimId="c_comp_1"
        dimension="competition"
        claimText={claim}
        version={1}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Challenge" }));

    await waitFor(() => {
      expect(screen.getByText("Removed")).toBeInTheDocument();
    });

    const struck = screen.getByText(claim);
    expect(struck).toHaveClass("line-through");
    expect(
      screen.getByText(/archived repositories inactive since 2022/i),
    ).toBeInTheDocument();
    expect(screen.getByText("+0.5")).toBeInTheDocument();
  });

  it("renders Upheld without inventing a score delta when none is returned", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ChallengeControl
        ideaId="idea_worked_example"
        claimId="c_demand_1"
        dimension="demand_pain"
        claimText="Teams report manual review delays."
        version={1}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Challenge" }));

    await waitFor(() => {
      expect(screen.getByText("Upheld")).toBeInTheDocument();
    });

    expect(screen.queryByText(/Score delta/i)).not.toBeInTheDocument();
  });
});
