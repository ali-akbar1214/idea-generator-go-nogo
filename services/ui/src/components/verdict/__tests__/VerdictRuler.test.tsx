import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerdictRuler } from "../VerdictRuler";

const THRESHOLDS = { T_no: 50, T_go: 70, floor: 1.5 };

describe("VerdictRuler", () => {
  it.each([
    { score: 49.9, verdict: "NO-GO" as const, expectedText: "NO-GO" },
    { score: 50, verdict: "PIVOT" as const, expectedText: "PIVOT" },
    { score: 69.9, verdict: "PIVOT" as const, expectedText: "PIVOT" },
    { score: 70, verdict: "GO" as const, expectedText: "GO" },
  ])(
    "renders boundary score $score with API verdict $verdict",
    ({ score, verdict, expectedText }) => {
      render(
        <VerdictRuler
          score={score}
          verdict={verdict}
          thresholds={THRESHOLDS}
          size="lg"
        />,
      );

      expect(screen.getByTestId("verdict-ruler-score")).toHaveTextContent(
        score.toFixed(1),
      );
      const svg = screen.getByRole("img");
      expect(svg).toHaveAttribute(
        "aria-label",
        expect.stringContaining(`API verdict ${expectedText}`),
      );
    },
  );

  it("renders the API verdict verbatim without recalculating from score and thresholds", () => {
    // Score is 70.0 (>= T_go) yet API returned PIVOT (e.g., due to a failed constraint)
    render(
      <VerdictRuler
        score={70}
        verdict="PIVOT"
        thresholds={THRESHOLDS}
        size="lg"
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("API verdict PIVOT"),
    );

    // Score is 49.9 (< T_no) yet API returned GO
    render(
      <VerdictRuler
        score={49.9}
        verdict="GO"
        thresholds={THRESHOLDS}
        size="lg"
      />,
    );
    const imgs = screen.getAllByRole("img");
    expect(imgs[1]).toHaveAttribute(
      "aria-label",
      expect.stringContaining("API verdict GO"),
    );
  });

  it("marks nearest threshold and sensitivity count when BORDERLINE", () => {
    render(
      <VerdictRuler
        score={70.5}
        verdict="GO"
        thresholds={THRESHOLDS}
        stability="BORDERLINE"
        sensitivity={{ runs: 20, flipped: 4 }}
        confidence={0.74}
        size="lg"
      />,
    );

    expect(screen.getByTestId("verdict-ruler-borderline")).toHaveTextContent(
      "Near T_go (70) · Flipped in 4 of 20 runs",
    );
    expect(screen.getByTestId("verdict-ruler-confidence")).toHaveTextContent(
      "74%",
    );
  });

  it("returns null for INSUFFICIENT_EVIDENCE or missing score", () => {
    const { container } = render(
      <VerdictRuler
        verdict="INSUFFICIENT_EVIDENCE"
        thresholds={THRESHOLDS}
        size="lg"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
