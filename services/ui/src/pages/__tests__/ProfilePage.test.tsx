import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { resetMockStore } from "../../mocks/scenarios";
import { server } from "../../mocks/server";
import { renderWithProviders } from "../../test/renderWithProviders";
import { ProfilePage } from "../ProfilePage";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  resetMockStore();
});
afterAll(() => server.close());

describe("ProfilePage", () => {
  it("displays derived hours, warns on unsaved changes, and validates fields", async () => {
    const user = userEvent.setup();

    renderWithProviders(<ProfilePage />, { withAuth: true });

    await waitFor(() => {
      expect(screen.getByTestId("derived-total-hours")).toHaveTextContent(
        "Derived total: 120 hrs (240 team hrs)",
      );
    });

    const hoursInput = screen.getByLabelText("Hours per week");
    await user.clear(hoursInput);
    await user.type(hoursInput, "15");

    expect(screen.getByTestId("derived-total-hours")).toHaveTextContent(
      "Derived total: 180 hrs (360 team hrs)",
    );
    expect(
      screen.getByText(/You have unsaved profile changes/i),
    ).toBeInTheDocument();

    // Token input keyboard addition
    const skillsInput = screen.getByLabelText("Skills");
    await user.type(skillsInput, "Docker{enter}");
    expect(screen.getByText("Docker")).toBeInTheDocument();

    // Client validation error when hours > 100
    await user.clear(hoursInput);
    await user.type(hoursInput, "150");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    expect(
      await screen.findByText("Must be 100 hours or less."),
    ).toBeInTheDocument();
  });
});
