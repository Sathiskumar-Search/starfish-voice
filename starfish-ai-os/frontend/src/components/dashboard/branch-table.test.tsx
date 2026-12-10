import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BranchTable } from "./branch-table";

describe("BranchTable", () => {
  it("labels demo data and shows health", () => {
    render(
      <BranchTable
        demo
        branches={[
          { id: "b1", name: "Branch 01 · Demo", manager: "AI Branch Manager", departments: 4, production_pct: 64, sales_mtd_inr: 2_980_000, open_tasks: 57, health: "delayed" },
        ]}
      />,
    );
    expect(screen.getByText("Delayed")).toBeInTheDocument();
    expect(screen.getByText(/demo values/i)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
  });

  it("explains an empty scope", () => {
    render(<BranchTable demo={false} branches={[]} />);
    expect(screen.getByText(/No branches are in your access scope/)).toBeInTheDocument();
  });
});
