import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getResearchRecordBySlug } from "../client/src/data/researchRecords";
import { SITE_DESC } from "../shared/const";

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const sourceBody = (text: string, endHeading: string) => text.replace(/^---\n[\s\S]*?\n---\n/, "").split(endHeading)[0];

const cases = [
  { slug: "whittaker-clark-daniels-bankruptcy-estate", file: "whittaker-estate-record.md", dateField: "publication_date", endHeading: "## Research, disclosure, and draft history", bodyHash: "b7f72f2542c97b0d3bac0299c1c984939a89fe0a25c990e0194b6cca8ba1cbb6" },
  { slug: "imerys-talc-america-proposed-trust", file: "imerys-proposed-trust-record.md", dateField: "published_at", endHeading: "## Authorship, review and draft history", bodyHash: "ebce3199a8fd3e5d72ede05a447d7bd060fd14bae0684aff71625d363e312eb0" },
];

describe("December 29 bounded public metadata closeout", () => {
  it.each(cases)("aligns published metadata for $slug without advancing source dates", ({ slug, file, dateField }) => {
    const record = getResearchRecordBySlug(slug)!;
    const bundled = read(`client/src/data/research-records/${file}`);
    const publicCopy = read(`client/public/research-records/${file}`);
    expect(publicCopy).toBe(bundled);
    expect(record.markdown).toBe(bundled);
    expect(bundled).toContain("publication_status: published");
    expect(bundled).toContain(`${dateField}: 2026-10-26`);
    expect(bundled).toContain("metadata_corrected_on: 2026-12-29");
    expect(bundled).toContain("the CLEO-approved, Charles-authorized record was published October 26, 2026");
    expect(bundled).toContain("This correction is not a new editorial or legal review.");
    expect(bundled).toContain("No attorney is credited as reviewing this specific record.");
    expect(bundled).not.toMatch(/publication_status: draft[-_]only|publication_date: null|published_at: null|this is an unpublished Tier 2 draft|CLEO final QA pending|Charles publication gate pending/);
    expect(record.publishedAt).toBe("2026-10-26");
    expect(record.sourceCutoffAt).toBe("2026-10-26");
    expect(record.statusAsOf).toBe("2026-10-26");
    expect(record.sourceFiles[0].sha256).toBe(sha(bundled));
  });

  it.each(cases)("preserves the substantive source body for $slug byte-for-byte", ({ file, endHeading, bodyHash }) => {
    expect(sha(sourceBody(read(`client/public/research-records/${file}`), endHeading))).toBe(bodyHash);
  });

  it("removes Imerys implementation-only instructions and labels historical companions accurately", () => {
    const imerys = read("client/public/research-records/imerys-proposed-trust-record.md");
    expect(imerys).not.toContain("Non-public implementation handoff");
    expect(imerys).not.toContain("(uncreated)");
    expect(imerys).not.toContain("No publication, deployment, merge, site-main commit");
    expect(imerys).toContain("legal_review_completed: false");
    expect(imerys).toContain("legal_reviewers: []");
    expect(imerys).toContain("An implementation-only handoff was removed from the public record and retained privately.");
    const renderer = read("client/src/pages/ResearchRecordDetail.tsx");
    expect(renderer).toContain("their draft-stage workflow statements are historical, not current release holds");
    expect(renderer).toContain('record.recordKind === "confirmed-plan" ? "Each file below is the exact reviewed Markdown artifact');
  });

  it("retains the metadata-only baseline separately from the later bounded data revision", () => {
    const raw = read("client/src/data/trust-figures.json");
    // The prior metadata-only baseline was 5f13d167…; the bounded December 31 data revision is separately pinned.
    expect(sha(raw)).toBe("9cfc00dc5f0effada9818853973b9349922d8afbff8ce360ddd57a042bb5eb61");
    expect(JSON.parse(raw).asOf).toBe("2026-12-31");
    const figures = JSON.parse(raw);
    const guide = read("client/public/llms.txt");
    expect(guide).toContain("# Last updated: 2026-12-31");
    expect(guide).toContain("Danziger & De Llano, LLP (Houston, TX)");
    expect(guide).not.toContain("Dallas, TX");
    expect(guide).toContain(`dataset snapshot: ${figures.asOf}`);
    expect(guide).toContain(`asset-point reference date ${figures.aggregate.remainingAssetsPointAsOf}`);
    expect(guide).toContain(`payout-series reference date ${figures.aggregate.cumulativePayoutsBottomUpAsOf}`);
    expect(guide).toContain(figures.aggregate.remainingAssetsPoint.toLocaleString("en-US"));
    expect(guide).toContain(figures.aggregate.cumulativePayoutsBottomUp.toLocaleString("en-US"));
    expect(guide).toContain(`across ${figures.aggregate.trustsWithFigures} of ${figures.aggregate.activeTrustsTracked} active tracker records`);
    expect(guide).toContain("not a common financial-statement date or a full-census re-verification");
  });

  it("removes the unsupported homepage amount without fabricating a replacement balance", () => {
    expect(SITE_DESC).not.toContain("$17B+");
    expect(SITE_DESC).not.toMatch(/\$[\d.]+B/);
    expect(SITE_DESC).toContain("reporting dates, and source qualifications");
  });
});
