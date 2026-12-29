import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { RESEARCH_RECORDS, RESEARCH_RECORD_SOURCE_TEXT, getResearchRecordBySlug } from "../client/src/data/researchRecords";

const root = process.cwd();
const expectedHashes = {
  "uniroyal-confirmed-plan-record.md": "b516c3721436800b18a1bda1b5084027bf76547457106354a7fcaae878bbfb1a",
  "whittaker-estate-record.md": "561ce7ddb624380f5ae19d303315bc90076e52c5a88c5bac26214e1db13390b2",
  "whittaker-sources.md": "7f36e163fff4c857e0d5e32065c21a8f3e3ab4440d217862ba98947f41266788",
  "whittaker-status-note.md": "853a52aef8e2fe588a71e8b1f3c713b68510d5e0266aa22fe7b8af5725a03746",
  "imerys-proposed-trust-record.md": "5c9e12a38250d7bf920da2aed7086e86652bf38aedcffc2638c0836c49cb2803",
  "imerys-sources.md": "73987dec09316712c90870f2925f21093648a841550c7d4ffd42b293bb5667ab",
  "imerys-status-note.md": "032c1fe8206cddf8282188728a58782c43b2d8cc285a75709aa451f671117d50",
} as const;

function sha256(path: string) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

describe("approved Tier 2 non-operating research records", () => {
  it("retains published source files and approved metadata corrections identically in bundled and public paths", () => {
    for (const [name, hash] of Object.entries(expectedHashes)) {
      const bundled = resolve(root, "client/src/data/research-records", name);
      const publicCopy = resolve(root, "client/public/research-records", name);
      expect(sha256(bundled)).toBe(hash);
      expect(sha256(publicCopy)).toBe(hash);
      expect(readFileSync(publicCopy)).toEqual(readFileSync(bundled));
    }
  });

  it("routes all records as non-operating research only and exposes their reviewed source packages", () => {
    expect(RESEARCH_RECORDS.map((record) => record.slug)).toEqual([
      "whittaker-clark-daniels-bankruptcy-estate",
      "imerys-talc-america-proposed-trust",
      "uniroyal-asbestos-personal-injury-trust",
    ]);
    for (const record of RESEARCH_RECORDS) {
      expect(record.sourceFiles).toHaveLength(record.slug === "uniroyal-asbestos-personal-injury-trust" ? 1 : 3);
      expect(record.seoDescription).toContain("operating");
      for (const source of record.sourceFiles) {
        expect(source.href).toMatch(/^\/research-records\/.+\.md$/);
        expect(source.sha256).toHaveLength(64);
      }
    }
    expect(getResearchRecordBySlug("whittaker-clark-daniels-bankruptcy-estate")?.recordKind).toBe("bankruptcy-estate");
    expect(getResearchRecordBySlug("imerys-talc-america-proposed-trust")?.recordKind).toBe("proposed-trust");
    expect(getResearchRecordBySlug("no-such-record")).toBeUndefined();
    expect(RESEARCH_RECORD_SOURCE_TEXT["whittaker-clark-daniels-bankruptcy-estate"].record).toContain("not an operating asbestos-trust record");
    expect(RESEARCH_RECORD_SOURCE_TEXT["imerys-talc-america-proposed-trust"].record).toContain("no confirmed plan or operating Section 524(g) trust");
    expect(RESEARCH_RECORD_SOURCE_TEXT["whittaker-clark-daniels-bankruptcy-estate"].record).toContain("$535 million Estate Claims Settlement");
    expect(RESEARCH_RECORD_SOURCE_TEXT["imerys-talc-america-proposed-trust"].record).toContain("Ivory America / Cyprus Personal Injury Trust");
  });

  it("keeps the special records out of the operating-trust dataset and makes all canonical routes SSR-addressable", () => {
    const figures = readFileSync(resolve(root, "client/src/data/trust-figures.json"), "utf8");
    const route = readFileSync(resolve(root, "client/src/pages/TrustRecordRoute.tsx"), "utf8");
    const renderer = readFileSync(resolve(root, "client/src/pages/ResearchRecordDetail.tsx"), "utf8");
    const prefetch = readFileSync(resolve(root, "client/src/ssr/prefetch.ts"), "utf8");
    const trustsIndex = readFileSync(resolve(root, "client/src/pages/Trusts.tsx"), "utf8");
    const sitemap = readFileSync(resolve(root, "client/public/sitemap.xml"), "utf8");

    expect(figures).not.toContain('"slug": "whittaker-clark-daniels-bankruptcy-estate"');
    expect(figures).not.toContain('"slug": "imerys-talc-america-proposed-trust"');
    expect(figures).not.toContain('"slug": "uniroyal-asbestos-personal-injury-trust"');
    expect(route).toContain("getResearchRecordBySlug(slug)");
    expect(renderer).toContain("This is not an operating trust record.");
    expect(renderer).toContain("No attorney is credited as reviewing this specific record.");
    expect(renderer).toContain("Published source package");
    expect(prefetch).toContain("getResearchRecordBySlug(slug)");
    expect(trustsIndex).toContain("data-non-operating-research-records");
    expect(trustsIndex).toContain("excluded from the table above, the trust counts, payment-percentage summaries, net-asset totals, and cumulative-payment totals");
    expect(sitemap).toContain("https://asbestostrusts.org/trusts/whittaker-clark-daniels-bankruptcy-estate");
    expect(sitemap).toContain("https://asbestostrusts.org/trusts/imerys-talc-america-proposed-trust");
    expect(sitemap).toContain("https://asbestostrusts.org/trusts/uniroyal-asbestos-personal-injury-trust");
  });

  it("publishes only the approved Uniroyal confirmed-plan record with explicit operating exclusions", () => {
    const record = getResearchRecordBySlug("uniroyal-asbestos-personal-injury-trust");
    expect(record?.recordKind).toBe("confirmed-plan");
    expect(record?.statusAsOf).toBe("2026-12-09");
    expect(record?.sourceCutoffAt).toBe("2026-12-09");
    expect(record?.publishedAt).toBe("2026-12-14");
    const markdown = record!.markdown;
    expect(markdown).toContain("**Effectiveness:** **November 30, 2026**");
    expect(markdown).toContain("## Recent events / status — December 9, 2026");
    expect(markdown).toContain("RSA commitment");
    expect(markdown).toContain("not a verified funding receipt or current trust asset balance");
    expect(markdown).toContain("**Trust claims process:** **Not verified open.**");
    expect(markdown).toContain("**Payment percentage:** **None established in the materials located.**");
    expect(markdown).toContain("No attorney is represented as having reviewed this record.");
    expect(markdown).toContain("ANCHOR edited and CLEO final QA approved December 14, 2026");
    expect(markdown).toContain("Charles approved publication December 14, 2026");
    expect(markdown).not.toMatch(/26-18671|Debevoise|5%|Pending verification|<!--/);
    expect(markdown.match(/^## References$/gm)).toHaveLength(1);
    expect(markdown.match(/^## Recent events \/ status/gm)).toHaveLength(1);
    expect(markdown.match(/^\[\d+\]:/gm)).toHaveLength(11);
    expect(markdown.indexOf("## Recent events / status")).toBeGreaterThan(markdown.indexOf("## Record snapshot"));
    expect(markdown.indexOf("## Recent events / status")).toBeLessThan(markdown.indexOf("## Plan structure and funding"));
    expect(record?.sourceFiles.map((file) => file.href)).toEqual(["/research-records/uniroyal-confirmed-plan-record.md"]);
    expect(record?.sourceFiles[0].sha256).toBe("b516c3721436800b18a1bda1b5084027bf76547457106354a7fcaae878bbfb1a");
  });
});
