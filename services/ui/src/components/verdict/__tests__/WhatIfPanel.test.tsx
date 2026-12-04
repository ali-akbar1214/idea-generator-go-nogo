import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  WORKED_EXAMPLE_V1,
  WORKED_EXAMPLE_V2,
} from "../../../mocks/fixtures/verdicts";
import { VersionDiff } from "../VersionDiff";
import { WhatIfPanel } from "../WhatIfPanel";

describe("WhatIfPanel & VersionDiff", () => {
  it("does not optimistically mutate current score when Apply change is clicked", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();

    render(
      <WhatIfPanel
        verdict={WORKED_EXAMPLE_V1}
        onApply={onApply}
        applyingId={null}
      />,
    );

    expect(screen.getByText("Current: 70.5")).toBeInTheDocument();
    expect(screen.getByText("Projected: 73.5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply change" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Current: 70.5")).toBeInTheDocument();
  });

  it("renders v1 to v2 diff with changed dimension and stability upgrade", () => {
    render(
      <VersionDiff previous={WORKED_EXAMPLE_V1} current={WORKED_EXAMPLE_V2} />,
    );

    expect(screen.getByTestId("version-diff")).toBeInTheDocument();
    expect(screen.getByText("Competition")).toBeInTheDocument();
    expect(screen.getByText("2.0")).toBeInTheDocument();
    expect(screen.getByText("3.0")).toBeInTheDocument();
    expect(screen.getByText("(+1.0)")).toBeInTheDocument();
    expect(screen.getByText("BORDERLINE")).toBeInTheDocument();
    expect(screen.getByText("STABLE")).toBeInTheDocument();
  });
});
