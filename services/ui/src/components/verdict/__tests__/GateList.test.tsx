import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GateList } from "../GateList";

describe("GateList", () => {
  it("renders gates in exact decision order and shows Not evaluated for omitted later gates", () => {
    const { container } = render(
      <GateList
        gates={{
          risk: "pass",
          evidence: "pass",
          feasibility: "fail",
        }}
        gateDetails={{
          evidence: "5 sources across 3 platforms",
          feasibility: "320 estimated hours vs 240 available (+80 hr gap)",
          risk: "No policy blockers",
        }}
      />,
    );

    const rows = Array.from(
      container.querySelectorAll('[data-testid^="gate-row-"]'),
    ).map((el) => el.getAttribute("data-testid"));

    expect(rows).toEqual([
      "gate-row-evidence",
      "gate-row-feasibility",
      "gate-row-risk",
      "gate-row-duplicate",
    ]);

    expect(
      screen.getByText("320 estimated hours vs 240 available (+80 hr gap)"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("gate-row-duplicate")).toHaveTextContent(
      "Not evaluated",
    );
  });
});
