import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import figures from "../client/src/data/trust-figures.json";
import { OFFICIAL_PAYMENT_NOTICES } from "../client/src/data/paymentNoticeHistory";
import { primarySourceDocumentsBySlug } from "../client/src/data/primarySourceDocuments";
import { figureProvenance } from "../client/src/data/figureProvenance";

type Row = Record<string, any>;
const rows = figures.trusts as Row[];
const byName = (name: string) => rows.find((r) => r.name === name)!;
const christyName = "Christy Refractories Asbestos PI Trust";
const celotexName = "Celotex Asbestos Settlement Trust";
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === "object"
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])])) : value;
const hash = (value: any) => createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");

describe("December 31 bounded Christy/Celotex reconciliation", () => {
  it("uses Christy's later official 35% notice without inventing a publication date", () => {
    const r = byName(christyName);
    expect(r).toMatchObject({ paymentPercentage: 35, paymentPctEffective: "2026-11-02", paymentPctSourceStatus: "established", paymentPctConfidence: "filed", direction: "down", docket: "08-48541" });
    expect(r.paymentPercentageSourceUrl).toContain("www.christy-trust.com/assets/uploadedFiles/Christy%20Trust_Notice");
    expect(r.paymentPctNoticePublishedAt).toBeUndefined();
    expect(r.paymentPercentageSource).toContain("notice body is undated");
    expect(r.paymentPctTimingNote).toContain("index update label");
    expect(r.paymentPctScopeNote).toContain("§5.1(c)");
    expect(r.paymentPctScopeNote).toContain("Disease Level I");
    expect(r.paymentPctHistoricalNote).toContain("not a current rate");
    const notice = OFFICIAL_PAYMENT_NOTICES.find((n) => n.id === "christy-2026-11-02")!;
    expect(notice).toMatchObject({ noticeKind: "current_rate_statement", currentPercentage: 35, effectiveDate: "2026-11-02" });
    expect(notice.publishedDate).toBeUndefined();
    expect(notice.priorPercentage).toBeUndefined();
  });

  it("keeps liquidity installments separate from the rate and expected payments separate from paid", () => {
    const r = byName(christyName);
    expect(r.note).toContain("50% of the amount after the payment percentage is applied");
    expect(r.note).toContain("through December 31, 2026");
    expect(r.note).toContain("expected in January 2027");
    expect(r.note).toContain("payment then has not been verified");
    expect(r.paymentPercentage).not.toBe(17.5);
    const documents = primarySourceDocumentsBySlug["christy-refractories-asbestos-pi-trust"];
    expect(documents.some((doc) => doc.url.includes("ce29f1fd-5469-4ac4-8505-98deeda4625c.pdf") && doc.dateLabel === "Notice dated 2026-04-17")).toBe(true);
    expect(documents.some((doc) => doc.title.startsWith("Historical payment-percentage notice") && doc.citation.includes("not the current rate"))).toBe(true);
  });

  it("preserves the two statements' units, exact court locators and special-purpose scope", () => {
    const christy = byName(christyName);
    const celotex = byName(celotexName);
    expect(christy).toMatchObject({ netAssets: 10693653, assetsAsOf: "2025-12-31", netAssetsConfidence: "filed" });
    expect(christy.assetsBasis).toContain("net claimants' equity");
    expect(christy.assetsBasis).toContain("Doc 368");
    expect(christy.assetsBasis).toContain("p. 6");
    expect(christy.assetsBasis).toContain("court-hosted bytes not independently verified");
    expect(celotex).toMatchObject({ netAssets: 369567682, assetsAsOf: "2025-12-31", netAssetsConfidence: "filed", paymentPercentage: 7, paymentPctEffective: "2023-06-23" });
    expect(celotex.assetsBasis).toContain("whole-trust net assets (PI/PD mandate)");
    expect(celotex.assetsBasis).toContain("Doc 14439-1");
    expect(celotex.assetsBasis).toContain("attachment p. 9 of 28");
    expect(celotex.assetsBasis).toContain("$417,042 investment carrying value");
    expect(celotex.assetsBasis).toContain("not line-by-line GAAP consolidation");
    expect(christy.assetsBasisUrl).toBeUndefined();
    expect(celotex.assetsBasisUrl).toBeUndefined();
  });

  it("reconstructs the changed sum and source subtotals while retaining dates, coverage and modeled upper estimate", () => {
    expect(figures.asOf).toBe("2026-12-31");
    expect(figures.aggregate).toMatchObject({ remainingAssetsPoint: 16010550554, remainingAssetsLow: 16010550554, remainingAssetsHigh: 21821068941, remainingAssetsPointAsOf: "2026-12-31", trustsWithFigures: 44, activeTrustsTracked: 54, cumulativePayoutsBottomUpAsOf: "2026-08-29" });
    const included = rows.filter((r) => r.netAssets != null && r.status !== "closed");
    const filed = included.filter((r) => (r.netAssetsConfidence ?? r.confidence) === "filed");
    const secondary = included.filter((r) => (r.netAssetsConfidence ?? r.confidence) === "secondary");
    expect(filed).toHaveLength(22);
    expect(secondary).toHaveLength(22);
    expect(filed.reduce((s, r) => s + r.netAssets, 0)).toBe(8662715759);
    expect(secondary.reduce((s, r) => s + r.netAssets, 0)).toBe(7347834795);
    expect(16097458607 - 12641969 - 454527419 + 10693653 + 369567682).toBe(figures.aggregate.remainingAssetsPoint);
    expect(figures.aggregate.remainingAssetsPointMethodology).toContain("not a current census or a guaranteed lower bound");
    expect(figures.aggregate.remainingAssetsPointMethodology).toContain("other records were not reverified");
    expect(figures.aggregate.remainingAssetsPointMethodology).not.toContain("true current balance is higher");
  });

  it("keeps every other record, including Eagle-Picher and Keene, and the entire payout series unchanged", () => {
    expect(hash(rows.filter((r) => ![christyName, celotexName].includes(r.name)))).toBe("6a22265f749339d772133b0b8175d021309674f41f655745e48bdcdcb18e7a86");
    expect(hash(figures.bottomUpPayouts)).toBe("70e30d852fe7e68945e9f8294a5a89e58552a636496786d649b78573b259e9fb");
    expect(hash(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([key]) => key === "name" || key.startsWith("cumulative")))))).toBe("5e748571b59cb32164580dfa9fcd812e4c48cf8af586645cdbd3a6aac5d34c07");
    expect(byName("Eagle-Picher Industries PI Settlement Trust")).toMatchObject({ paymentPercentage: null, netAssets: 298142186, assetsAsOf: "2022-12-31" });
    expect(byName("Keene Creditors Trust")).toMatchObject({ paymentPercentage: 1.05, netAssets: 20896919, assetsAsOf: "2021-12-31" });
  });

  it("records exact old/new history and does not publish third-party verification copies or unverified neutral links", () => {
    const entry = figureProvenance.find((e) => e.id === "2026-12-31-christy-celotex-filed-assets")!;
    expect(entry).toMatchObject({ priorValue: "$16,097,458,607 across 44 records", currentValue: "$16,010,550,554 across 44 records" });
    expect(entry.explanation).toContain("Court-stamped, publisher-modified copies");
    expect(entry.sources.every((s) => s.evidenceClass === "audit" && s.url.startsWith("/trusts/"))).toBe(true);
    // Inherited secondary payout-source labels are unchanged, not new financial-PDF citations.
    expect(JSON.stringify([byName(christyName), byName(celotexName), ...figures.changes.filter((c) => c.date === "2026-12-31")])).not.toContain("asbestosclaims.law");
    for (const path of ["client/src/data/paymentNoticeHistory.ts", "client/src/data/primarySourceDocuments.ts", "client/src/pages/Corrections.tsx", "client/src/data/figureProvenance.ts", "client/public/llms.txt"]) {
      expect(read(path)).not.toContain("asbestosclaims.law");
    }
    expect(read("client/src/pages/Corrections.tsx")).toContain("08-41019 → 08-48541");
    expect(read("client/public/llms.txt")).toContain("not a common financial-statement date or a full-census re-verification");
  });
});
