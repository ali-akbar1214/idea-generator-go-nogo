import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  INSUFFICIENT_LOW_CONF_VERDICT,
  INSUFFICIENT_THIN_VERDICT,
} from "../../../mocks/fixtures/verdicts";
import { InsufficientEvidenceView } from "../InsufficientEvidenceView";

describe("InsufficientEvidenceView", () => {
  it("states missing sources and platforms, lists found evidence, offers next steps, and renders no ruler", async () => {
    const user = userEvent.setup();
    const onRefine = vi.fn();
    const onDeeper = vi.fn();

    render(
      <InsufficientEvidenceView
        verdict={INSUFFICIENT_THIN_VERDICT}
        onRefineIdea={onRefine}
        onRequestDeeperSearch={onDeeper}
      />,
    );

    expect(screen.getByText("INSUFFICIENT EVIDENCE")).toBeInTheDocument();
    expect(
      screen.getByText(/At least 1 more independent source \(2 found vs 3 required\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/At least 1 additional distinct platform \(1 found vs 2 required\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/What was found \(2 records\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("verdict-ruler")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refine idea" }));
    expect(onRefine).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", { name: "Request deeper search" }),
    );
    expect(onDeeper).toHaveBeenCalledTimes(1);
  });

  it("displays low-confidence threshold detail when confidence < 0.50", () => {
    render(
      <InsufficientEvidenceView
        verdict={INSUFFICIENT_LOW_CONF_VERDICT}
        onRefineIdea={vi.fn()}
        onRequestDeeperSearch={vi.fn()}
      />,
    );

    expect(screen.getByText(/Observed confidence: 0\.38/)).toBeInTheDocument();
    expect(
      screen.getByText(/Scorer confidence at or above 0\.50/),
    ).toBeInTheDocument();
  });
});
