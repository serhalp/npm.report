import { render, screen, within } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import TrustView from "./TrustView.svelte";
import { trustReport } from "../test/fixtures";
import type { TrustReport } from "#shared/types";

describe("TrustView", () => {
  test("renders the unified 3-stat hero with inline tier breakdown and scope metadata", () => {
    const report: TrustReport = {
      ...trustReport,
      summary: {
        scopeLabel: "ALL org packages",
        orgs: ["acme"],
        total: 8,
        provenance: 6,
        trustedPublisher: 4,
        stagedPublish: 2,
        deprecated: 3,
        byLevel: {
          stagedPublish: 2,
          trustedPublisher: 2,
          provenance: 2,
          none: 2,
        },
      },
    };

    const { container } = render(TrustView, {
      props: { report, onToast: vi.fn<(message: string) => void>() },
    });

    const stats = container.querySelectorAll(".trust-summary__grid .stat");
    expect(stats).toHaveLength(3);

    expect(stats[0]).toHaveTextContent("Strong trust");
    expect(stats[0]).toHaveTextContent("50% (4)");
    expect(stats[0]).toHaveTextContent("2 staged publish");
    expect(stats[0]).toHaveTextContent("2 trusted publisher");

    expect(stats[1]).toHaveTextContent("Any trust");
    expect(stats[1]).toHaveTextContent("75% (6)");
    expect(stats[1]).toHaveTextContent("4 strong");
    expect(stats[1]).toHaveTextContent("2 provenance only");

    expect(stats[2]).toHaveTextContent("No trust signal");
    expect(stats[2]).toHaveTextContent("25% (2)");
    expect(stats[2]).toHaveTextContent("no trust metadata detected");

    const meta = container.querySelector<HTMLElement>(".trust-summary__meta")!;
    expect(meta).toHaveTextContent("8 packages in scope");
    expect(meta).toHaveTextContent("all org packages");
    expect(within(meta).getByText(/deprecated latest/)).toHaveClass("flag");
    expect(meta).toHaveTextContent("3 deprecated latest");
  });

  test("preserves recency window scope notes and non-flagged zero deprecations", () => {
    const report: TrustReport = {
      ...trustReport,
      summary: {
        ...trustReport.summary,
        scopeLabel: "last 6 months",
        total: 1,
        deprecated: 0,
        byLevel: {
          stagedPublish: 0,
          trustedPublisher: 1,
          provenance: 0,
          none: 0,
        },
      },
    };

    const { container } = render(TrustView, {
      props: { report, onToast: vi.fn<(message: string) => void>() },
    });

    const meta = container.querySelector<HTMLElement>(".trust-summary__meta")!;
    expect(meta).toHaveTextContent("1 package in scope");
    expect(screen.getByText("last 6 months")).toBeInTheDocument();
    expect(meta).toHaveTextContent("0 deprecated latest");
    expect(within(meta).getByText(/deprecated latest/)).not.toHaveClass("flag");
    expect(screen.getByRole("table", { name: "Package trust level report" })).toBeInTheDocument();
  });
});
