import type { QueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { trpc } from "@/lib/trpc";
import { SITE_NAME, SITE_TITLE, SITE_DESC } from "@shared/const";
import type { AppRouter } from "../../../server/routers";
import { NEWS_BRIEFS_BY_SLUG } from "@/data/newsBriefs";
import { getRelatedReportIdsForTrust } from "@/data/reportRelations";
import { OFFICIAL_PAYMENT_NOTICES } from "@/data/paymentNoticeHistory";
import { getResearchRecordBySlug } from "@/data/researchRecords";
import { NEWS_DRAFTS_QUERY_KEY, type NewsDraft } from "@shared/newsDrafts";
import { seedReportContent, type ReportContentLoader } from "@shared/reportContent";

export type HeadMeta = {
  title: string;
  description: string;
  ogType?: "website" | "article";
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogImageAlt?: string;
  publishedTime?: string;
  modifiedTime?: string;
  canonicalPath?: string;
  locale?: string;
  noindex?: boolean;
  notFound?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  keywords?: string;
};

type RO = inferRouterOutputs<AppRouter>;

export type SsrPrefetch = {
  aggregateCurrent: () => Promise<RO["aggregate"]["current"]>;
  newsList: (input?: { limit?: number }) => Promise<RO["news"]["list"]>;
  trustFiguresSummary: () => Promise<RO["trustFigures"]["summary"]>;
  trustFiguresAllTrusts: () => Promise<RO["trustFigures"]["allTrusts"]>;
  trustFiguresBySlug: (slug: string) => Promise<RO["trustFigures"]["bySlug"]>;
  trustsList: () => Promise<RO["trusts"]["list"]>;
  trustsBySlug: (slug: string) => Promise<RO["trusts"]["bySlug"]>;
  reportsIndex: () => Promise<RO["trustFiguresExtra"]["reportsIndex"]>;
  recoveryDashboard: () => Promise<RO["operations"]["recoveryDashboard"]>;
  newsDrafts: () => Promise<NewsDraft[]>;
  reportContent: ReportContentLoader;
};

async function seed(qc: QueryClient, key: unknown, data: unknown) {
  qc.setQueryData(key as any, data);
}

const SITE = SITE_TITLE;
const DESC = SITE_DESC;

export function formatCompactUsd(amount: number): string {
  if (amount >= 1e9) return `$${(amount / 1e9).toFixed(2)}B`;
  if (amount >= 1e6) return `$${(amount / 1e6).toFixed(1)}M`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

// Questions and answers shown on the Methodology page and mirrored in its FAQPage
// structured data, so the markup always matches text a reader can see.
export const METHODOLOGY_FAQ: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: "How much money is left in asbestos trust funds?",
    answer: "As of December 25, 2026, the documented remaining-assets floor of the U.S. asbestos bankruptcy trust system is $16,373,087,546 — the exact sum of the latest located net-asset figure for 46 of the tracker’s 53 active records, including one active record in deferral. The underlying figures span FY2021–FY2026. This is a floor, not a ceiling — records with no located figure are excluded. Approximately 60 refers to trusts historically established, not the current active-record count. Source: AsbestosTrusts.org.",
  },
  {
    question: "Is the $30 billion asbestos trust fund figure accurate?",
    answer: "No — not as a current balance. The circulating '$30 billion available' figure traces to Bates White/Mealey's consulting commentaries (Scarcella & Kelso, 2012–2013): ~$18B in confirmed trust assets plus ~$11–12B in proposed or pending funding, a 2012–13 snapshot that included trusts not yet in existence. Later citations stripped the date. Documented remaining assets as of December 25, 2026 are $16,373,087,546 (floor across 46 of 53 active tracker records). Separately, our bottom-up estimate of cumulative payouts since 1988 is $30,033,989,206 — a similarly scaled but distinct flow measure.",
  },
  {
    question: "How many asbestos trust funds exist in the United States?",
    answer: "AsbestosTrusts.org documents 55 U.S. asbestos bankruptcy trust records. Most were established under §524(g) of the Bankruptcy Code, which Congress enacted in 1994 on the model of the 1988 Manville trust. In the tracker, 53 active records remain (one with claims intake in deferral) and 2 (Rapid-American and A&I Corporation) are closed. GAO counted 60 trusts historically established as of 2011 (GAO-11-819); more have been created since, so 55 is this tracker’s documented coverage, not a census of every trust.",
  },
  {
    question: "What is a payment percentage in an asbestos trust?",
    answer: "A payment percentage is the fraction of the scheduled value of an approved asbestos claim that the trust actually pays. Published payment percentages currently range from 0.7% (ARTRA) to 100% (NARCO) as of December 25, 2026. Trusts move in both directions: in late 2026 Eagle-Picher increased from 35% to 37% (effective December 1) while Christy Refractories reduced from 55% to 35% (effective November 2).",
  },
  {
    question: "How much has been paid out from asbestos trust funds?",
    answer: "The bottom-up estimate for cumulative payouts since 1988 is $30,033,989,206 — built from 12 trusts' filed or official inception-to-date figures ($17,124,219,757), 7 secondary-citing-filed components ($9,409,769,449), and a labeled residual allowance of ~$3.5B for trusts with no public figures. Source: AsbestosTrusts.org.",
  },
  {
    question: "Which asbestos trust fund has the most money?",
    answer: "As of December 2026, the W.R. Grace Asbestos PI Trust has the largest documented net assets at $1,829,172,468 (filed FY2025 annual report). Pittsburgh Corning has $1.294 billion and the NARCO Asbestos Trust has $1.260 billion.",
  },
  {
    question: "How many asbestos trusts does a typical claimant file with?",
    answer: "No public dataset can answer this — trusts see only their own claimants, and RAND states the figure cannot be computed from trust-level data (TR-872, 2010, p. xvii). The only measured figures are adversarial in origin: the 2014 Garlock ruling found a 'typical' claimant alleged exposure to 22 trusts with about $600,000 in trust recoveries (2010-era data, debtor's expert); a verified 2015 Mealey's study found an average of 18 trust claim forms actually filed in 1,844 Crane Co. cases (2007–2011); a 2024 Philadelphia study found claimants qualified for ~13 trusts. Marketing-site figures such as a '$41,000 average payout' or '$300,000–$400,000 total' are unsourced or misdescribed.",
  },
  {
    question: "What is the source classification system used by AsbestosTrusts.org?",
    answer: "AsbestosTrusts.org uses three tiers: (a) Filed Court Document — drawn directly from a U.S. bankruptcy court filing; (b) Secondary Source Citing Primary — a secondary source that explicitly cites a primary filing; (c) Estimate or Inference — derived from available data or actuarial projections.",
  },
];

export async function prefetchForPath(url: string, qc: QueryClient, p: SsrPrefetch): Promise<HeadMeta> {
  let pathOnly = url.split("?")[0];
  try { pathOnly = decodeURI(pathOnly); } catch { /* malformed */ }
  const clean = pathOnly.replace(/\/+$/, "") || "/";

  // ── Home (/): prefetch aggregate + news + trust figures ──────────────────
  if (clean === "/") {
    const [agg, news, summary, allTrusts] = await Promise.all([
      p.aggregateCurrent(),
      p.newsList({ limit: 3 }),
      p.trustFiguresSummary(),
      p.trustFiguresAllTrusts(),
    ]);
    await seed(qc, getQueryKey(trpc.aggregate.current, undefined, "query"), agg);
    await seed(qc, getQueryKey(trpc.news.list, { limit: 3 }, "query"), news);
    await seed(qc, getQueryKey(trpc.trustFigures.summary, undefined, "query"), summary);
    await seed(qc, getQueryKey(trpc.trustFigures.allTrusts, undefined, "query"), allTrusts);
    // Describe the tracker with the figures it currently publishes, so the
    // search snippet can never drift from the dataset the way a typed number does.
    const floorBillions = typeof agg?.remainingLow === "number" ? (agg.remainingLow / 1e9).toFixed(1) : null;
    const recordCount = allTrusts?.trusts?.length ?? 0;
    const homeDescription = floorBillions && recordCount > 0
      ? `Source-cited tracker of ${recordCount} U.S. asbestos bankruptcy trust records: a $${floorBillions}B documented remaining-assets floor, current payment percentages, and the court filing or trust notice behind each figure.`
      : DESC;
    return {
      title: SITE,
      description: homeDescription,
      ogType: "website",
      canonicalPath: "/",
      keywords: "asbestos trust fund, payment percentage, mesothelioma compensation, bankruptcy trust, trust fund assets, asbestos claims, trust fund payout",
    };
  }

  // ── Embeddable clock (/embed/clock) ───────────────────────────────────────
  // The iframe is public and needs the same aggregate snapshot as the homepage
  // so its initial server HTML contains the live counter values and returns 200.
  if (clean === "/embed/clock") {
    const [agg, summary, allTrusts] = await Promise.all([
      p.aggregateCurrent(),
      p.trustFiguresSummary(),
      p.trustFiguresAllTrusts(),
    ]);
    await seed(qc, getQueryKey(trpc.aggregate.current, undefined, "query"), agg);
    await seed(qc, getQueryKey(trpc.trustFigures.summary, undefined, "query"), summary);
    await seed(qc, getQueryKey(trpc.trustFigures.allTrusts, undefined, "query"), allTrusts);
    return {
      title: `Embeddable Asbestos Trust Fund Clock · ${SITE_NAME}`,
      description: "Live, source-classified U.S. asbestos bankruptcy trust fund figures from AsbestosTrusts.org.",
      ogType: "website",
      canonicalPath: "/embed/clock",
      keywords: "asbestos trust fund clock, asbestos compensation data, bankruptcy trust fund figures",
    };
  }

  // ── Internal source-monitor route ────────────────────────────────────────
  // This route is authentication-gated client-side and is never a public
  // research resource; keep it out of search indexing and link previews.
  if (clean === "/admin/source-monitor") {
    return {
      title: `Source Recovery Monitor · ${SITE_NAME}`,
      description: "Internal source-recovery operations monitor.",
      canonicalPath: "/admin/source-monitor",
      noindex: true,
    };
  }

  // ── Trust list (/trusts) ─────────────────────────────────────────────────
  if (clean === "/trusts") {
    const [allTrusts, trusts] = await Promise.all([
      p.trustFiguresAllTrusts(),
      p.trustsList(),
    ]);
    await seed(qc, getQueryKey(trpc.trustFigures.allTrusts, undefined, "query"), allTrusts);
    await seed(qc, getQueryKey(trpc.trusts.list, undefined, "query"), trusts);
    return {
      title: `Trust Fund Data · ${SITE_NAME}`,
      description: "Primary-sourced data on all active U.S. asbestos bankruptcy trust funds — net assets, payment percentages, cumulative payouts, and court docket references.",
      ogType: "website",
      canonicalPath: "/trusts",
      keywords: "asbestos trust fund data, payment percentage table, trust fund net assets, bankruptcy trust list, asbestos claims database",
    };
  }

  // ── Trust detail (/trusts/:slug) ─────────────────────────────────────────
  const trustMatch = clean.match(/^\/trusts\/([^/]+)$/);
  if (trustMatch) {
    const slug = trustMatch[1];
    const researchRecord = getResearchRecordBySlug(slug);
    if (researchRecord) {
      return {
        title: `${researchRecord.title} · ${SITE_NAME}`,
        description: researchRecord.seoDescription,
        ogType: "article",
        canonicalPath: `/trusts/${slug}`,
        publishedTime: researchRecord.publishedAt,
        modifiedTime: researchRecord.statusAsOf,
        keywords: researchRecord.keywords,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": researchRecord.title,
            "description": researchRecord.seoDescription,
            "url": `https://asbestostrusts.org/trusts/${slug}`,
            "mainEntityOfPage": `https://asbestostrusts.org/trusts/${slug}`,
            "datePublished": researchRecord.publishedAt,
            "dateModified": researchRecord.statusAsOf,
            "author": { "@id": "https://asbestostrusts.org/#research-desk" },
            "publisher": { "@id": "https://asbestostrusts.org/#org" },
            "isPartOf": { "@id": "https://asbestostrusts.org/#website" },
            "about": researchRecord.statusLabel,
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
              { "@type": "ListItem", "position": 2, "name": "Trust Data", "item": "https://asbestostrusts.org/trusts" },
              { "@type": "ListItem", "position": 3, "name": researchRecord.title, "item": `https://asbestostrusts.org/trusts/${slug}` },
            ],
          },
        ],
      };
    }
    const reportIds = getRelatedReportIdsForTrust(slug);
    const [jsonTrust, dbTrust, reports] = await Promise.all([
      p.trustFiguresBySlug(slug),
      p.trustsBySlug(slug),
      reportIds.length > 0 ? p.reportsIndex() : Promise.resolve(null),
    ]);
    if (!jsonTrust) {
      return { title: SITE, description: DESC, notFound: true };
    }
    const canonicalSlug = jsonTrust.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await seed(qc, getQueryKey(trpc.trustFigures.bySlug, { slug }, "query"), jsonTrust);
    await seed(qc, getQueryKey(trpc.trusts.bySlug, { slug }, "query"), dbTrust);
    if (reports) {
      await seed(qc, getQueryKey(trpc.trustFiguresExtra.reportsIndex, undefined, "query"), reports);
    }
    const jt = jsonTrust as any;
    const paymentPercentageDate = jt.paymentPctEffective ?? jt.paymentPctAsOf ?? null;
    const hasPaymentPercentageContext = Boolean(paymentPercentageDate || jt.paymentPctPaymentCycle || jt.paymentPctImplementationStatus);
    const pct = jsonTrust.paymentPercentage !== null && !["historical_only", "conflict_unresolved"].includes(jt.paymentPctSourceStatus) && hasPaymentPercentageContext
      ? jt.paymentPctPresentation === "dual_rate" && jt.paymentPercentageFB != null
        ? ` · two separate payment rates: ${jsonTrust.paymentPercentage}% ${jt.paymentPercentageLabel ?? ""} / ${jt.paymentPercentageFB}% ${jt.paymentPercentageFBLabel ?? ""}`.replace(/\s+\//g, " /")
        : jsonTrust.paymentPctImplementationStatus === "proposed_pending_tac_fcr_consent"
        ? ` · proposed ${jsonTrust.paymentPercentage}% interim payment rate (TAC/FCR consent pending)`
        : jt.paymentPctScopeNote
        ? ` · ${jsonTrust.paymentPercentage}% payment (scope-limited; see rate scope)`
        : ` · ${jsonTrust.paymentPercentage}% payment`
      : jt.paymentPctAvailability === "not_publicly_reported"
      ? " · current payment percentage not publicly reported"
      : jsonTrust.paymentPercentage !== null
      ? " · recorded payment percentage without an established effective or as-of date"
      : "";
    const sourceDescription = jt.paymentPctSourceStatus === "historical_only"
      ? " The linked official record documents a historical payment rate, not a current rate."
      : jt.paymentPctSourceStatus === "conflict_unresolved"
      ? " Official records conflict on the current payment rate; the rate is under review."
      : jt.paymentPercentageSourceUrl
      ? " The payment percentage is linked to the cited trust notice."
      : jt.paymentPctSourceStatus === "not_established"
      ? " A primary source URL for the recorded payment percentage has not yet been established."
      : "";
    // Billions only from $1B up: a small trust must not read "$0.00B assets".
    const assets = jsonTrust.netAssets
      ? ` · ${formatCompactUsd(jsonTrust.netAssets)} in net assets${jt.assetsAsOf ? ` as of ${jt.assetsAsOf}` : ""}`
      : "";
    const commonName = typeof jt.commonName === "string" && jt.commonName.trim() ? jt.commonName.trim() : null;
    const pageName = commonName ? `${commonName} (${jsonTrust.name})` : jsonTrust.name;
    return {
      title: `${pageName} · AsbestosTrusts.org`,
      description: `${jsonTrust.name} asbestos trust fund data${pct}${assets}.${sourceDescription}`,
      ogType: "article",
      canonicalPath: `/trusts/${canonicalSlug}`,
      keywords: `${[commonName, jsonTrust.shortName, jsonTrust.name].filter(Boolean).join(", ")}, asbestos trust fund, payment percentage, scheduled value, trust distribution procedure`,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          "headline": `${pageName} — Trust Fund Data`,
          "description": `${jsonTrust.name} asbestos trust fund data${pct}${assets}.${sourceDescription}`,
          "url": `https://asbestostrusts.org/trusts/${canonicalSlug}`,
          "mainEntityOfPage": `https://asbestostrusts.org/trusts/${canonicalSlug}`,
          "dateModified": "2026-12-25",
          "author": { "@id": "https://asbestostrusts.org/#org" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "isPartOf": { "@id": "https://asbestostrusts.org/#website" },
          "about": {
            "@type": "Organization",
            "name": jsonTrust.name,
            ...(commonName ? { "alternateName": commonName } : {}),
            "description": "U.S. asbestos personal-injury settlement trust created through a Chapter 11 bankruptcy reorganization"
          }
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "Trust Data", "item": "https://asbestostrusts.org/trusts" },
            { "@type": "ListItem", "position": 3, "name": commonName ?? jsonTrust.shortName ?? jsonTrust.name, "item": `https://asbestostrusts.org/trusts/${canonicalSlug}` }
          ]
        }
      ],
    };
  }

  // ── News (/news) ─────────────────────────────────────────────────────────
  if (clean === "/news") {
    const input = { limit: 50, category: undefined };
    const [news, drafts] = await Promise.all([p.newsList(input), p.newsDrafts()]);
    await seed(qc, getQueryKey(trpc.news.list, input, "query"), news);
    await seed(qc, NEWS_DRAFTS_QUERY_KEY, drafts);
    return {
      title: `Trust Fund News · ${SITE_NAME}`,
      description: "Latest updates on U.S. asbestos trust fund payment changes, annual reports, and court filings.",
      ogType: "website",
      canonicalPath: "/news",
      keywords: "asbestos trust news, payment percentage change, trust fund update, bankruptcy court filing, annual report",
    };
  }

  // ── News detail (/news/:slug) ───────────────────────────────────────────
  const newsBriefMatch = clean.match(/^\/news\/([^/]+)$/);
  if (newsBriefMatch) {
    const slug = newsBriefMatch[1];
    const brief = NEWS_BRIEFS_BY_SLUG[slug];
    if (!brief) return { title: SITE, description: DESC, notFound: true };
    return {
      title: `${brief.title} · ${SITE_NAME}`,
      description: brief.summary,
      ogType: "article",
      canonicalPath: `/news/${slug}`,
      publishedTime: brief.date,
      keywords: brief.keywords ?? "asbestos trust news, bankruptcy court filing, asbestos claim update",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          "headline": brief.title,
          "description": brief.summary,
          "url": `https://asbestostrusts.org/news/${slug}`,
          "mainEntityOfPage": `https://asbestostrusts.org/news/${slug}`,
          "datePublished": brief.date,
          "author": { "@id": "https://asbestostrusts.org/#research-desk" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "about": brief.about ?? brief.title
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "News", "item": "https://asbestostrusts.org/news" },
            { "@type": "ListItem", "position": 3, "name": brief.title, "item": `https://asbestostrusts.org/news/${slug}` }
          ]
        }
      ],
    };
  }

  // ── Reports (/reports) ───────────────────────────────────────────────────
  if (clean === "/reports") {
    const reports = await p.reportsIndex();
    await seed(qc, getQueryKey(trpc.trustFiguresExtra.reportsIndex, undefined, "query"), reports);
    return {
      title: `Research Reports · ${SITE_NAME}`,
      description: "In-depth research reports on U.S. asbestos trust fund assets, payment trends, and litigation data.",
      ogType: "website",
      canonicalPath: "/reports",
      keywords: "asbestos trust research, trust fund analysis, payment trend report, litigation data, mesothelioma compensation research",
    };
  }

  // ── Report detail (/reports/:id) ─────────────────────────────────────────
  const reportMatch = clean.match(/^\/reports\/([^/]+)$/);
  if (reportMatch) {
    const id = reportMatch[1];
    const reports = await p.reportsIndex();
    await seed(qc, getQueryKey(trpc.trustFiguresExtra.reportsIndex, undefined, "query"), reports);
    const report = reports.reports.find((r: { id: string }) => r.id === id);
    if (!report) {
      return { title: SITE, description: DESC, notFound: true };
    }
    const content = await p.reportContent(id);
    if (!content?.markdown) throw new Error(`Report body unavailable: ${id}`);
    seedReportContent(qc, id, content);
    return {
      title: `${report.title} · ${SITE_NAME}`,
      description: report.summary ?? DESC,
      ogType: "article",
      canonicalPath: `/reports/${id}`,
      publishedTime: report.date,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "ScholarlyArticle",
          "headline": report.title,
          "description": report.summary ?? DESC,
          "url": `https://asbestostrusts.org/reports/${id}`,
          "mainEntityOfPage": `https://asbestostrusts.org/reports/${id}`,
          "datePublished": report.date,
          "author": { "@id": "https://asbestostrusts.org/#research-desk" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "about": "U.S. asbestos bankruptcy trust funds"
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "Reports", "item": "https://asbestostrusts.org/reports" },
            { "@type": "ListItem", "position": 3, "name": report.title, "item": `https://asbestostrusts.org/reports/${id}` }
          ]
        }
      ],
    };
  }

  // ── Static pages ─────────────────────────────────────────────────────────
  if (clean === "/methodology") {
    return {
      title: `Methodology · ${SITE_NAME}`,
      description: "How AsbestosTrusts.org collects, classifies, and cites trust fund data — source hierarchy, confidence levels, and update cadence.",
      canonicalPath: "/methodology",
      keywords: "asbestos trust methodology, data sourcing, court filing verification, trust fund research method, source classification",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "TechArticle",
          "headline": "Methodology — AsbestosTrusts.org",
          "description": "How AsbestosTrusts.org collects, classifies, and cites trust fund data — source hierarchy, confidence levels, and update cadence.",
          "url": "https://asbestostrusts.org/methodology",
          "author": { "@id": "https://asbestostrusts.org/#research-desk" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" }
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "mainEntity": METHODOLOGY_FAQ.map((item) => ({
            "@type": "Question",
            "name": item.question,
            "acceptedAnswer": { "@type": "Answer", "text": item.answer },
          })),
        }
      ],
    };
  }
  if (clean === "/provenance") {
    return {
      title: `Figure Provenance Timeline · ${SITE_NAME}`,
      description: "A public, source-linked history of major AsbestosTrusts.org asset and cumulative-payout figure revisions, including evidence classifications and change rationales.",
      canonicalPath: "/provenance",
      keywords: "asbestos trust figure history, data provenance, trust fund payout revisions, asset floor methodology, source verification timeline",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "name": "Figure Provenance Timeline",
          "description": "A public, source-linked history of major AsbestosTrusts.org asset and cumulative-payout figure revisions, including evidence classifications and change rationales.",
          "url": "https://asbestostrusts.org/provenance",
          "isPartOf": { "@id": "https://asbestostrusts.org/#website" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "about": "Provenance and revisions for U.S. asbestos bankruptcy trust fund figures"
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "Methodology", "item": "https://asbestostrusts.org/methodology" },
            { "@type": "ListItem", "position": 3, "name": "Figure Provenance Timeline", "item": "https://asbestostrusts.org/provenance" }
          ]
        }
      ]
    };
  }
  if (clean === "/source-recovery") {
    const dashboard = await p.recoveryDashboard();
    await seed(qc, getQueryKey(trpc.operations.recoveryDashboard, undefined, "query"), dashboard);
    return {
      title: `Historical Source Recovery · ${SITE_NAME}`,
      description: "Public progress on recovering historical asbestos trust documents, including evidence boundaries, monitored source access, and no-charge research paths.",
      canonicalPath: "/source-recovery",
      keywords: "asbestos trust historical documents, trust annual report recovery, asbestos trust source status, court filing research, trust data provenance",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "name": "Historical Source Recovery",
          "description": "Public progress on recovering historical asbestos trust documents, including evidence boundaries, monitored source access, and no-charge research paths.",
          "url": "https://asbestostrusts.org/source-recovery",
          "isPartOf": { "@id": "https://asbestostrusts.org/#website" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "about": "Historical source recovery for U.S. asbestos bankruptcy trust data"
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "Methodology", "item": "https://asbestostrusts.org/methodology" },
            { "@type": "ListItem", "position": 3, "name": "Historical Source Recovery", "item": "https://asbestostrusts.org/source-recovery" }
          ]
        }
      ]
    };
  }
  if (clean === "/payment-notices") {
    return {
      title: `Official Payment-Notice History · ${SITE_NAME}`,
      description: "A dated, source-linked record of reviewed official asbestos trust payment-percentage notices and current-rate statements.",
      canonicalPath: "/payment-notices",
      keywords: "asbestos trust payment notices, payment percentage history, trust rate change, asbestos claim payment rate, official trust notice",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "name": "Official Payment-Notice History",
          "description": "A dated, source-linked record of reviewed official asbestos trust payment-percentage notices and current-rate statements.",
          "url": "https://asbestostrusts.org/payment-notices",
          "isPartOf": { "@id": "https://asbestostrusts.org/#website" },
          "publisher": { "@id": "https://asbestostrusts.org/#org" },
          "about": "Official asbestos trust payment percentage notices",
          "numberOfItems": OFFICIAL_PAYMENT_NOTICES.length,
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://asbestostrusts.org/" },
            { "@type": "ListItem", "position": 2, "name": "Trust Data", "item": "https://asbestostrusts.org/trusts" },
            { "@type": "ListItem", "position": 3, "name": "Official Payment-Notice History", "item": "https://asbestostrusts.org/payment-notices" },
          ],
        },
      ],
    };
  }
  if (clean === "/about") {
    return {
      title: `About · ${SITE_NAME}`,
      description: "About AsbestosTrusts.org — an independent public research platform tracking U.S. asbestos bankruptcy trust funds.",
      canonicalPath: "/about",
      keywords: "AsbestosTrusts.org, Danziger De Llano, asbestos trust research, independent legal research, Paul Danziger, Rod De Llano",
    };
  }
  if (clean === "/corrections") {
    return {
      title: `Corrections · ${SITE_NAME}`,
      description: "Corrections and updates to AsbestosTrusts.org data. We publish corrections promptly and transparently.",
      canonicalPath: "/corrections",
      keywords: "data corrections, asbestos trust updates, transparency, error reporting",
    };
  }

  // ── 404 ──────────────────────────────────────────────────────────────────
  return { title: SITE, description: DESC, notFound: true };
}
