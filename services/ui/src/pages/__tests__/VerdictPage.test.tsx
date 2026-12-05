import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Verdict } from "../../api/types";
import { EVIDENCE_FIXTURES } from "../../mocks/fixtures/evidence";
import {
  FAIL_FEASIBILITY_VERDICT,
  INSUFFICIENT_THIN_VERDICT,
  PIVOT_VERDICT,
  STABLE_GO_VERDICT,
  WORKED_EXAMPLE_V1,
} from "../../mocks/fixtures/verdicts";
import { renderWithProviders } from "../../test/renderWithProviders";
import { VerdictPage } from "../VerdictPage";

describe("VerdictPage", () => {
  it("renders the worked example GO BORDERLINE verdict with exact weights and score", () => {
    renderWithProviders(
      <VerdictPage initialVersions={[WORKED_EXAMPLE_V1]} />,
      { withAuth: true },
    );

    expect(screen.getByTestId("verdict-word")).toHaveTextContent("GO");
    expect(screen.getByTestId("verdict-stability")).toHaveTextContent(
      "BORDERLINE",
    );
    expect(screen.getByTestId("verdict-ruler-score")).toHaveTextContent("70.5");
    expect(screen.getByTestId("verdict-ruler-borderline")).toHaveTextContent(
      "Flipped in 4 of 20 runs",
    );
    expect(
      screen.getByText("Decision support, not a prediction of success."),
    ).toBeInTheDocument();
  });

  it.each([
    { fixture: STABLE_GO_VERDICT, word: "GO" },
    { fixture: PIVOT_VERDICT, word: "PIVOT" },
    { fixture: FAIL_FEASIBILITY_VERDICT, word: "NO-GO" },
  ])("renders $word verdict dossier cleanly", ({ fixture, word }) => {
    renderWithProviders(<VerdictPage initialVersions={[fixture]} />, {
      withAuth: true,
    });
    expect(screen.getByTestId("verdict-word")).toHaveTextContent(word);
  });

  it("renders INSUFFICIENT_EVIDENCE without weighted score or ruler", () => {
    renderWithProviders(
      <VerdictPage initialVersions={[INSUFFICIENT_THIN_VERDICT]} />,
      { withAuth: true },
    );
    expect(
      screen.getByTestId("insufficient-evidence-view"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("verdict-ruler")).not.toBeInTheDocument();
  });

  it("renders malicious HTML in evidence and reason strictly as plain text and blocks javascript: URLs", () => {
    const xssPayload =
      'Payload <img src=x onerror=alert(1)><script>alert("xss")</script> text';
    const xssVerdict: Verdict = {
      ...STABLE_GO_VERDICT,
      reason: xssPayload,
      evidence: {
        ev_untrusted_xss: EVIDENCE_FIXTURES.ev_untrusted_xss!,
      },
    };

    const { container } = renderWithProviders(
      <VerdictPage initialVersions={[xssVerdict]} />,
      { withAuth: true },
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(xssPayload)).toBeInTheDocument();
    expect(
      screen.getByText(EVIDENCE_FIXTURES.ev_untrusted_xss!.quote),
    ).toBeInTheDocument();
    expect(screen.getByText("Link withheld")).toBeInTheDocument();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
  });
});
