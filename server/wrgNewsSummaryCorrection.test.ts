import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  WRG_CORRECTED_SUMMARY,
  WRG_FY2025_NEWS_TITLE,
  WRG_OBSOLETE_SUMMARY,
  shouldCorrectWrgAnnualReportSummary,
} from "./db";

const seedSource = readFileSync(resolve(process.cwd(), "seed.mjs"), "utf8");
const figures = JSON.parse(
  readFileSync(resolve(process.cwd(), "client/src/data/trust-figures.json"), "utf8")
) as { trusts: Array<{ name: string; paymentPercentage?: number | null }> };

describe("W.R. Grace FY2025 annual-report news row", () => {
  it("no longer states a payment percentage the trust record contradicts", () => {
    const wrg = figures.trusts.find((trust) => trust.name === "W.R. Grace Asbestos PI Trust");
    expect(wrg?.paymentPercentage).not.toBe(100);
    expect(seedSource).not.toContain("The trust maintains a 100% payment percentage.");
    expect(WRG_CORRECTED_SUMMARY).not.toMatch(/payment percentage/i);
  });

  it("limits the production repair to the exact legacy title and summary", () => {
    expect(shouldCorrectWrgAnnualReportSummary({ title: WRG_FY2025_NEWS_TITLE, summary: WRG_OBSOLETE_SUMMARY })).toBe(true);
    expect(shouldCorrectWrgAnnualReportSummary({ title: WRG_FY2025_NEWS_TITLE, summary: WRG_CORRECTED_SUMMARY })).toBe(false);
    expect(shouldCorrectWrgAnnualReportSummary({ title: "Another headline", summary: WRG_OBSOLETE_SUMMARY })).toBe(false);
  });
});
