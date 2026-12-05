import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ClarifyingQuestion } from "../ClarifyingQuestion";

describe("ClarifyingQuestion", () => {
  it("renders why_it_matters and submits selected option to resume run", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ClarifyingQuestion
        question={{
          question_id: "q_1",
          text: "Will the tool run locally or on a server?",
          why_it_matters:
            "Server hosting changes Feasibility hours and Risk score.",
          input_type: "select",
          options: ["Local CLI", "Hosted server"],
        }}
        onSubmitAnswer={onSubmit}
      />,
    );

    expect(
      screen.getByText(
        "Server hosting changes Feasibility hours and Risk score.",
      ),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Submit answer & resume" }),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Local CLI"));
    await user.click(
      screen.getByRole("button", { name: "Submit answer & resume" }),
    );
    expect(onSubmit).toHaveBeenCalledWith("q_1", "Local CLI");
  });
});
