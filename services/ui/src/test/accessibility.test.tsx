import { screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import {
  INSUFFICIENT_THIN_VERDICT,
  WORKED_EXAMPLE_V1,
} from "../mocks/fixtures/verdicts";
import { resetMockStore } from "../mocks/scenarios";
import { server } from "../mocks/server";
import { AuthPage } from "../pages/AuthPage";
import { ComparePage } from "../pages/ComparePage";
import { DiscoverPage } from "../pages/DiscoverPage";
import { HistoryPage } from "../pages/HistoryPage";
import { OpsPage } from "../pages/ops/OpsPage";
import { ProfilePage } from "../pages/ProfilePage";
import { StyleguidePage } from "../pages/StyleguidePage";
import { ValidatePage } from "../pages/ValidatePage";
import { VerdictPage } from "../pages/VerdictPage";
import { renderWithProviders } from "./renderWithProviders";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  resetMockStore();
});
afterAll(() => server.close());

async function expectAccessible(container: HTMLElement) {
  const results = await axe(container, {
    rules: {
      // jsdom does not implement HTMLCanvasElement.getContext used by axe color-contrast
      "color-contrast": { enabled: false },
    },
  });
  expect(results).toHaveNoViolations();
}

describe("Accessibility audit (vitest-axe)", () => {
  it("AuthPage has no axe violations", async () => {
    const { container } = renderWithProviders(<AuthPage mode="login" />, {
      withAuth: true,
    });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    await expectAccessible(container);
  });

  it("ProfilePage has no axe violations", async () => {
    const { container } = renderWithProviders(<ProfilePage />, {
      withAuth: true,
    });
    await waitFor(() =>
      expect(screen.getByTestId("derived-total-hours")).toBeInTheDocument(),
    );
    await expectAccessible(container);
  });

  it("DiscoverPage has no axe violations", async () => {
    const { container } = renderWithProviders(<DiscoverPage />, {
      withAuth: true,
    });
    await waitFor(() =>
      expect(
        screen.getByRole("table"),
      ).toBeInTheDocument(),
    );
    await expectAccessible(container);
  });

  it("ValidatePage has no axe violations", async () => {
    const { container } = renderWithProviders(<ValidatePage />, {
      withAuth: true,
    });
    expect(
      screen.getByRole("button", { name: "Run validation" }),
    ).toBeInTheDocument();
    await expectAccessible(container);
  });

  it("VerdictPage (GO BORDERLINE) has no axe violations", async () => {
    const { container } = renderWithProviders(
      <VerdictPage initialVersions={[WORKED_EXAMPLE_V1]} />,
      { withAuth: true },
    );
    expect(screen.getByTestId("verdict-word")).toBeInTheDocument();
    await expectAccessible(container);
  });

  it("VerdictPage (INSUFFICIENT_EVIDENCE) has no axe violations", async () => {
    const { container } = renderWithProviders(
      <VerdictPage initialVersions={[INSUFFICIENT_THIN_VERDICT]} />,
      { withAuth: true },
    );
    expect(
      screen.getByTestId("insufficient-evidence-view"),
    ).toBeInTheDocument();
    await expectAccessible(container);
  });

  it("HistoryPage has no axe violations", async () => {
    const { container } = renderWithProviders(<HistoryPage />, {
      withAuth: true,
    });
    await waitFor(() =>
      expect(screen.getByRole("table")).toBeInTheDocument(),
    );
    await expectAccessible(container);
  });

  it("ComparePage has no axe violations", async () => {
    const { container } = renderWithProviders(<ComparePage />, {
      withAuth: true,
    });
    await waitFor(() =>
      expect(screen.getByRole("table")).toBeInTheDocument(),
    );
    await expectAccessible(container);
  });

  it("OpsPage has no axe violations", async () => {
    const { container } = renderWithProviders(<OpsPage />, {
      withAuth: true,
    });
    await waitFor(() =>
      expect(screen.getByText("Cost per verdict")).toBeInTheDocument(),
    );
    await expectAccessible(container);
  });

  it("StyleguidePage has no axe violations", async () => {
    const { container } = renderWithProviders(<StyleguidePage />);
    expect(
      screen.getByText("Typography, tokens, and instruments"),
    ).toBeInTheDocument();
    await expectAccessible(container);
  });
});
