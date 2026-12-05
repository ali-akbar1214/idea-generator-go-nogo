import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalDialog } from "../ApprovalDialog";

const SAMPLE_APPROVAL = {
  approval_id: "apr_01",
  action: "Run deeper multi-platform search across GitHub and Reddit",
  estimated_cost_usd: 0.12,
  spent_usd: 0.04,
  budget_usd: 0.5,
};

describe("ApprovalDialog", () => {
  it("displays action, costs, budget, has no preselected button, and handles Approve and Decline", async () => {
    const user = userEvent.setup();
    const onDecision = vi.fn();

    render(
      <ApprovalDialog
        open={true}
        approval={SAMPLE_APPROVAL}
        onDecision={onDecision}
      />,
    );

    expect(screen.getByText(SAMPLE_APPROVAL.action)).toBeInTheDocument();
    expect(screen.getByText("$0.12")).toBeInTheDocument();
    expect(screen.getByText("$0.04")).toBeInTheDocument();
    expect(screen.getByText("$0.50")).toBeInTheDocument();

    const approveBtn = screen.getByRole("button", {
      name: "Approve deep search",
    });
    const declineBtn = screen.getByRole("button", { name: "Decline" });

    expect(approveBtn).not.toHaveAttribute("aria-pressed", "true");
    expect(declineBtn).not.toHaveAttribute("aria-pressed", "true");

    await user.click(approveBtn);
    expect(onDecision).toHaveBeenCalledWith(true);

    await user.click(declineBtn);
    expect(onDecision).toHaveBeenCalledWith(false);
  });
});
