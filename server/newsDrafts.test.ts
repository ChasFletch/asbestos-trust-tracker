import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseNewsDraft } from "./dataRoutes";

describe("news draft parser", () => {
  it("uses the first body paragraph as the card summary instead of exposing metadata", () => {
    const draft = parseNewsDraft(
      "2026-08-29-owens-illinois-payment-percentage-increase.md",
      `# Owens-Illinois Trust Raises Payment Percentage to 65%
date: 2026-08-29
category: payment_percentage
url: https://example.com/notice.pdf

The **Owens-Illinois Asbestos Personal Injury Trust** increased its payment percentage from **50% to 65%**.

## Tracker update`
    );

    expect(draft).toMatchObject({
      date: "2026-08-29",
      category: "payment_percentage",
      title: "Owens-Illinois Trust Raises Payment Percentage to 65%",
      url: "https://example.com/notice.pdf",
    });
    expect(draft.summary).toBe("The Owens-Illinois Asbestos Personal Injury Trust increased its payment percentage from 50% to 65%.");
    expect(draft.summary).not.toContain("date:");
    expect(draft.summary).not.toContain("category:");
    expect(draft.summary).not.toContain("url:");
  });

  it("ends long card summaries at a complete sentence rather than a fixed character boundary", () => {
    const firstSentence = `The confirmation order provides for a newly created asbestos personal-injury trust and channels specified liabilities to that trust under its proposed permanent channeling injunction.[1]`;
    const draft = parseNewsDraft(
      "2026-09-03-sentence-safe-summary.md",
      `# Sentence-safe summary\ndate: 2026-09-03\ncategory: system_update\n\n${firstSentence} ${"A later sentence that should not appear in the card summary. ".repeat(15)}`
    );

    expect(draft.summary.length).toBeLessThanOrEqual(400);
    expect(draft.summary).toMatch(/\.$/);
    expect(draft.summary).toContain(firstSentence);
  });

  it("labels Uniroyal hearing dates as official case-agent information without presenting them as filed material", () => {
    const uniroyal = readFileSync(
      resolve(process.cwd(), "client/src/data/news-drafts/2026-09-03-uniroyal-disclosure-hearing-sept-10.md"),
      "utf8"
    );

    expect(uniroyal).toContain("official case-agent site");
    expect(uniroyal).toContain("official case-agent source for hearing dates");
    expect(uniroyal).toContain("not a substitute for the complete court record");
    expect(uniroyal).not.toContain("filed/case-agent");
  });

  it("keeps the Hopeman confirmation update tied to primary docket sources and out of operational-trust status", () => {
    const hopeman = readFileSync(
      resolve(process.cwd(), "client/src/data/news-drafts/2026-09-03-hopeman-brothers-plan-confirmed.md"),
      "utf8"
    );

    expect(hopeman).toContain("https://www.veritaglobal.net/hopeman/document/2432428260820000000000005");
    expect(hopeman).toContain("https://www.veritaglobal.net/hopeman/document/2432428260901000000000001");
    expect(hopeman).toContain("trust is open or accepting claims");
    expect(hopeman).toContain("not included in the tracker’s operating-trust figures");
    expect(hopeman).not.toContain("establishing an asbestos personal injury trust");
  });

  it("renders the Hopeman card summary as a complete first sentence", () => {
    const hopeman = readFileSync(
      resolve(process.cwd(), "client/src/data/news-drafts/2026-09-03-hopeman-brothers-plan-confirmed.md"),
      "utf8"
    );
    const draft = parseNewsDraft("2026-09-03-hopeman-brothers-plan-confirmed.md", hopeman);

    expect(draft.summary).toContain("proposed permanent channeling injunction.[1]");
    expect(draft.summary).not.toContain("Eastern Distri");
  });

  it("prevents browser and edge caching of the draft feed after editorial corrections", () => {
    const dataRoutes = readFileSync(resolve(process.cwd(), "server/dataRoutes.ts"), "utf8");

    expect(dataRoutes).toContain('app.get("/api/news-drafts"');
    expect(dataRoutes).toContain('res.set("Cache-Control", "no-store")');
    expect(dataRoutes).toContain("news-drafts?ref=main&cachebust=${now}");
  });
});

describe("news draft parser header formats", () => {
  it("reads YAML front matter instead of falling back to the filename slug", () => {
    const draft = parseNewsDraft(
      "2026-10-05-armstrong-payment-percentage-reduction.md",
      `---
title: "Armstrong World Industries Asbestos Trust Cuts Payment Percentage to 7.8%"
date: 2026-10-05
trust: "Armstrong World Industries Asbestos PI Trust"
type: payment_percentage_change
source: "AWI Trust Notice of Payment Percentage Reduction, Oct 5, 2026"
confidence: "primary"
---

# Armstrong World Industries Asbestos Trust Cuts Payment Percentage to 7.8%

The Trust issued a notice dated October 5, 2026 proposing a reduction from 10.8% to 7.8%.

**Source:** [AWI Notice](https://example.com/notice.pdf)`
    );

    expect(draft.title).toBe("Armstrong World Industries Asbestos Trust Cuts Payment Percentage to 7.8%");
    expect(draft.date).toBe("2026-10-05");
    expect(draft.category).toBe("payment_change");
    expect(draft.summary).toBe("The Trust issued a notice dated October 5, 2026 proposing a reduction from 10.8% to 7.8%.");
    expect(draft.summary).not.toBe(draft.title);
  });

  it("uses the body heading as the title when front matter carries none", () => {
    const draft = parseNewsDraft(
      "2026-08-03-delaware-scotus-trust-records.md",
      `---
trust: system-wide
date: 2026-08-03
type: governance
---

# Delaware Supreme Court Ends Bid To Preserve Trust Claims Records

The court issued its ruling on August 3, 2026.`
    );

    expect(draft.title).toBe("Delaware Supreme Court Ends Bid To Preserve Trust Claims Records");
    expect(draft.category).toBe("system_update");
    expect(draft.summary).toBe("The court issued its ruling on August 3, 2026.");
  });

  it("keeps metadata out of the summary when a blank line follows the title", () => {
    const draft = parseNewsDraft(
      "2026-09-25-miyoshi-final-decree-talc-trust.md",
      `# Miyoshi Chapter 11 Case Closes

date: 2026-09-25
category: court_filing
url: https://example.com/final-decree.pdf

The court entered a **Final Decree on September 21, 2026**.`
    );

    expect(draft).toMatchObject({
      title: "Miyoshi Chapter 11 Case Closes",
      date: "2026-09-25",
      category: "court_filing",
      url: "https://example.com/final-decree.pdf",
    });
    expect(draft.summary).toBe("The court entered a Final Decree on September 21, 2026.");
  });

  it("parses every bundled draft into a real headline and a summary free of metadata", () => {
    const dir = resolve(process.cwd(), "client/src/data/news-drafts");
    for (const name of readdirSync(dir).filter((file) => file.endsWith(".md"))) {
      const draft = parseNewsDraft(name, readFileSync(resolve(dir, name), "utf8"));
      const slugTitle = name.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/\.md$/, "").replace(/-/g, " ");
      expect(draft.title, name).not.toBe(slugTitle);
      expect(draft.summary, name).not.toMatch(/^(date|category|url|title|type):/m);
      expect(draft.summary, name).not.toBe(draft.title);
      expect(draft.summary.length, name).toBeGreaterThan(40);
      expect(draft.date, name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("news draft summary formatting", () => {
  it("removes Markdown emphasis markers around case names", () => {
    const draft = parseNewsDraft(
      "2026-08-12-bestwall-scotus-cert-denial.md",
      `# Supreme Court Declines Bestwall Appeal\ndate: 2026-08-12\ncategory: court_filing\n\nThe docket in *Official Committee of Asbestos Claimants of Bestwall LLC v. Bestwall LLC*, No. 25-1013, records a denial.`
    );
    expect(draft.summary).toBe("The docket in Official Committee of Asbestos Claimants of Bestwall LLC v. Bestwall LLC, No. 25-1013, records a denial.");
  });
});
