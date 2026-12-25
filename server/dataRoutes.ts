import type { Express } from "express";
import { marked } from "marked";
import { getAllTrusts } from "./db";

const GITHUB_REPO = "ChasFletch/asbestos-trust-tracker";
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_REPO}`;
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_REPO}/main`;

const TRUST_FIGURES_RAW_URL = `${GITHUB_RAW_BASE}/client/src/data/trust-figures.json`;

export const trustFiguresSourceUrl = (cacheBuster: number) =>
  `${TRUST_FIGURES_RAW_URL}?cachebust=${cacheBuster}`;

// ── Cache slots ──────────────────────────────────────────────────────────────
let cachedFigures: unknown = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute; source data is maintained independently on GitHub

let cachedNewsDrafts: Array<NewsDraft> | null = null;
let newsDraftsCacheTs = 0;
let newsDraftsFetchGeneration = 0;
let newsDraftsCacheGeneration = 0;
const NEWS_CACHE_TTL = 15 * 60 * 1000; // 15 min

let cachedReportsIndex: unknown = null;
let reportsCacheTs = 0; // reset on every server start to force fresh fetch
// Force cache bust on each server restart by initialising to 0 (already the case)
// but also expose a manual bust endpoint for development

// ── Types ────────────────────────────────────────────────────────────────────
interface NewsDraft {
  filename: string;
  date: string;
  title: string;
  summary: string;
  category: string;
  url?: string;
}

const PREFERRED_NEWS_SUMMARY_LENGTH = 400;

function trimSummaryAtSentenceBoundary(text: string, preferredLength = PREFERRED_NEWS_SUMMARY_LENGTH): string {
  if (text.length <= preferredLength) return text;

  const boundaries = Array.from(text.matchAll(/[.!?](?:\[\d+\])?(?=\s|$)/g));
  const beforePreferredLength = boundaries.filter((boundary) => (boundary.index ?? 0) < preferredLength).at(-1);
  const boundary = beforePreferredLength ?? boundaries[0];

  if (!boundary || boundary.index === undefined) return text;
  return text.slice(0, boundary.index + boundary[0].length).trim();
}

const NEWS_DRAFT_CATEGORY_ALIASES: Record<string, string> = {
  payment_percentage_change: "payment_change",
  percentage_cut: "payment_change",
  percentage_increase: "payment_change",
  litigation: "court_filing",
  plan_confirmation: "court_filing",
  future_trust: "trust_news",
  governance: "system_update",
};

const unquoteDraftValue = (value: string) => value.trim().replace(/^["']|["']$/g, "");

export function parseNewsDraft(fileName: string, text: string): NewsDraft {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let title = fileName
    .replace(/^\d{4}-\d{2}-\d{2}-/, "")
    .replace(/\.md$/, "")
    .replace(/-/g, " ");
  let date = fileName.substring(0, 10);
  let category = "system_update";
  let url: string | undefined;
  let hasTitle = false;
  let cursor = 0;

  const applyMeta = (key: string, rawValue: string): boolean => {
    const value = unquoteDraftValue(rawValue);
    if (!value) return true;
    if (key === "title") { title = value; hasTitle = true; }
    else if (key === "date") date = value;
    else if (key === "category") category = value;
    else if (key === "type") category = NEWS_DRAFT_CATEGORY_ALIASES[value] ?? value;
    else if (key === "url") url = value;
    else return false;
    return true;
  };

  // Some drafts open with a YAML front-matter block (--- … ---) rather than the
  // "# Title / date: / category: / url:" header. Read it as metadata so the card
  // never falls back to the filename slug or shows metadata as its summary.
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end > 0) {
      for (const raw of lines.slice(1, end)) {
        const match = /^([A-Za-z_]+):\s*(.*)$/.exec(raw.trim());
        if (match) applyMeta(match[1], match[2]);
      }
      cursor = end + 1;
    }
  }

  // Header block: an optional "# Title" plus date/category/url lines, with or
  // without blank lines between them. The body starts at the first other line.
  let sawHeading = false;
  for (; cursor < lines.length; cursor++) {
    const line = lines[cursor].trim();
    if (!line) continue;
    if (!sawHeading && line.startsWith("# ")) {
      sawHeading = true;
      if (!hasTitle) title = line.slice(2).trim();
      continue;
    }
    const match = /^(date|category|url):\s*(.*)$/.exec(line);
    if (match) { applyMeta(match[1], match[2]); continue; }
    break;
  }
  const bodyStart = cursor;

  const firstParagraph = (lines.slice(bodyStart).join("\n").trim().split(/\n\n/)[0] ?? "")
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1$2")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
  const summary = trimSummaryAtSentenceBoundary(firstParagraph);

  return { filename: fileName, date, title, summary, category, url };
}

// ── Trust figures ────────────────────────────────────────────────────────────
export async function fetchTrustFigures(): Promise<unknown> {
  const now = Date.now();
  if (cachedFigures && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedFigures;
  }
  try {
    const res = await fetch(trustFiguresSourceUrl(now), {
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`GitHub raw fetch failed: ${res.status}`);
    cachedFigures = await res.json();
    cacheTimestamp = now;
    return cachedFigures;
  } catch (err) {
    console.error("[dataRoutes] GitHub fetch failed, returning cached or null:", err);
    return cachedFigures;
  }
}

// ── News drafts ──────────────────────────────────────────────────────────────
export async function fetchNewsDrafts(_strict = false): Promise<NewsDraft[]> {
  const now = Date.now();
  if (cachedNewsDrafts && now - newsDraftsCacheTs < NEWS_CACHE_TTL) {
    return cachedNewsDrafts;
  }
  const generation = ++newsDraftsFetchGeneration;
  // Both the API and strict SSR consume this cache. A failed listing or card
  // must reject for both: returning a partial feed would make it look complete.
  const listRes = await fetch(
    `${GITHUB_API_BASE}/contents/client/src/data/news-drafts?ref=main&cachebust=${now}`,
    {
      headers: {
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "asbestostrusts-server/1.0",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!listRes.ok) throw new Error(`News listing unavailable: ${listRes.status}`);
  const listing: unknown = await listRes.json();
  if (!Array.isArray(listing) || listing.some((f) => !f || typeof f.name !== "string")) {
    throw new Error("Invalid public news listing");
  }

  // Keep the existing newest-20 feed policy; publish to cache only once all
  // selected cards have been fetched and parsed successfully.
  const mdFiles = (listing as Array<{ name: string; download_url: unknown }>)
    .filter((f) => f.name.endsWith(".md"))
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(0, 20);
  const drafts = await Promise.all(mdFiles.map(async (f): Promise<NewsDraft> => {
    if (typeof f.download_url !== "string" || !f.download_url) {
      throw new Error(`News card URL unavailable: ${f.name}`);
    }
    const r = await fetch(f.download_url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`News card unavailable: ${f.name}`);
    const text = await r.text();
    if (!text.trim()) throw new Error(`News card is empty: ${f.name}`);
    return parseNewsDraft(f.name, text);
  }));

  // An older refresh can finish after a newer one. Do not replace or return
  // its older snapshot when a later-started complete refresh already won.
  if (generation < newsDraftsCacheGeneration && cachedNewsDrafts !== null) {
    return cachedNewsDrafts;
  }
  cachedNewsDrafts = drafts;
  newsDraftsCacheTs = Date.now();
  newsDraftsCacheGeneration = generation;
  return drafts;
}

// ── Reports index ────────────────────────────────────────────────────────────
export async function fetchReportsIndex(): Promise<unknown> {
  const now = Date.now();
  if (cachedReportsIndex && now - reportsCacheTs < CACHE_TTL_MS) {
    return cachedReportsIndex;
  }
  try {
    const res = await fetch(`${GITHUB_RAW_BASE}/reports/index.json`, {
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null; // file not yet created
    const data = await res.json();
    cachedReportsIndex = data;
    reportsCacheTs = now;
    return data;
  } catch {
    return cachedReportsIndex ?? null;
  }
}

// ── Individual report markdown ───────────────────────────────────────────────
interface ReportEntry { id: string; path: string; title?: string; date?: string; asOf?: string; }
const reportMarkdownCache = new Map<string, { content: string; ts: number }>();
const REPORT_MD_TTL = 60 * 60 * 1000;
const isSafeReportId = (id: string) => /^[A-Z0-9-]{3,64}$/.test(id);

export async function fetchReportMarkdown(reportId: string): Promise<string | null> {
  const cached = reportMarkdownCache.get(reportId);
  if (cached && Date.now() - cached.ts < REPORT_MD_TTL) return cached.content;
  const index = (await fetchReportsIndex()) as { reports?: ReportEntry[] } | null;
  if (!index?.reports) return null;
  const entry = index.reports.find((r: ReportEntry) => r.id === reportId);
  if (!entry?.path) return null;
  try {
    const url = `${GITHUB_RAW_BASE}/${entry.path}`;
    const res = await fetch(url, { headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const content = await res.text();
    reportMarkdownCache.set(reportId, { content, ts: Date.now() });
    return content;
  } catch {
    return reportMarkdownCache.get(reportId)?.content ?? null;
  }
}

// ── Express routes ───────────────────────────────────────────────────────────
export function registerDataRoutes(app: Express) {
  // /api/trust-figures — proxy the live GitHub JSON
  app.get("/api/trust-figures", async (_req, res) => {
    try {
      const data = await fetchTrustFigures();
      if (!data) {
        res.status(503).json({ error: "Trust figures temporarily unavailable" });
        return;
      }
      // The server retains a one-minute resilience cache, but browsers and
      // edge caches must not keep a prior source revision after a data update.
      res.set("Cache-Control", "no-store");
      res.json(data);
    } catch {
      res.status(500).json({ error: "Internal error" });
    }
  });

  // /trusts.csv — downloadable CSV of all trust records (JSON-first)
  app.get("/trusts.csv", async (_req, res) => {
    try {
      const data = await fetchTrustFigures() as any;
      const jsonTrusts = data?.trusts ?? [];
      const headers = [
        "name", "shortName", "commonName", "netAssets", "assetsAsOf", "assetsBasis",
        "paymentPercentage", "paymentPercentageLabel", "paymentPercentageFB", "paymentPercentageFBLabel", "paymentPctEffective", "paymentPctAsOf",
        "paymentPctPaymentCycle", "paymentPctTimingStatus", "paymentPctTimingNote", "paymentPctAvailability", "paymentPctAvailabilityNote", "paymentPctNoticePublishedAt", "paymentPctImplementationStatus", "paymentPctImplementationNote", "paymentPctScopeNote", "paymentPctHistoricalNote", "paymentPctSourceStatus", "paymentPercentageSourceUrl", "paymentPercentageFBSourceUrl",
        "status", "confidence", "note",
      ];
      const escape = (v: unknown) => {
        if (v == null) return "";
        const s = String(v);
        if (s.includes(",") || s.includes('"') || s.includes("\n")) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };
      const rows = [
        headers.join(","),
        ...jsonTrusts.map((t: any) => headers.map((h: string) => escape(t[h])).join(",")),
      ];
      res.set("Content-Type", "text/csv; charset=utf-8");
      res.set("Content-Disposition", 'attachment; filename="asbestos-trusts.csv"');
      res.set("Cache-Control", "no-store");
      res.send(rows.join("\r\n"));
    } catch {
      res.status(500).json({ error: "Failed to generate CSV" });
    }
  });

  // /api/news-drafts — weekly Kimi markdown drafts from GitHub
  app.get("/api/news-drafts", async (_req, res) => {
    try {
      const drafts = await fetchNewsDrafts();
      // The server retains a 15-minute resilience cache, but browsers and edge
      // caches must not retain removed or corrected editorial cards.
      res.set("Cache-Control", "no-store");
      res.json({ drafts });
    } catch {
      res.set("Cache-Control", "no-store");
      res.status(503).json({ error: "News drafts temporarily unavailable" });
    }
  });

  // /api/reports — quarterly reports index from GitHub
  app.get("/api/reports", async (_req, res) => {
    try {
      const data = await fetchReportsIndex();
      res.set("Cache-Control", "public, max-age=3600");
      res.json(data ?? { reports: [] });
    } catch {
      res.status(500).json({ error: "Failed to fetch reports index" });
    }
  });

  // /api/reports/:id/markdown — full markdown for a single report
  app.get("/api/reports/:id/markdown", async (req, res) => {
    try {
      const { id } = req.params;
      if (!isSafeReportId(id)) { res.status(400).json({ error: "Invalid report ID" }); return; }
      const content = await fetchReportMarkdown(id);
      if (!content) { res.status(404).json({ error: "Report not found" }); return; }
      res.set("Cache-Control", "public, max-age=3600");
      res.set("Content-Type", "text/plain; charset=utf-8");
      res.send(content);
    } catch { res.status(500).json({ error: "Failed to fetch report" }); }
  });

  // /api/reports/:id/pdf — styled printable HTML page (user prints to PDF via browser)
  app.get("/api/reports/:id/pdf", async (req, res) => {
    try {
      const { id } = req.params;
      if (!isSafeReportId(id)) { res.status(400).json({ error: "Invalid report ID" }); return; }
      const content = await fetchReportMarkdown(id);
      if (!content) { res.status(404).json({ error: "Report not found" }); return; }
      const bodyHtml = await marked.parse(content);
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${id} — AsbestosTrusts.org</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:wght@400;600;700&family=Source+Code+Pro:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Source Serif 4', Georgia, serif;
    font-size: 11pt;
    line-height: 1.65;
    color: #1a1a1a;
    background: #fff;
    max-width: 720px;
    margin: 0 auto;
    padding: 48px 40px;
  }
  .site-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 16px;
    border-bottom: 2px solid #c0392b;
    margin-bottom: 36px;
  }
  .site-name { font-size: 13pt; font-weight: 700; color: #c0392b; letter-spacing: 0.02em; }
  .report-id { font-family: 'Source Code Pro', monospace; font-size: 9pt; color: #666; background: #f5f5f5; padding: 3px 8px; border-radius: 3px; }
  h1 { font-size: 20pt; font-weight: 700; line-height: 1.25; margin-bottom: 8px; color: #111; }
  h2 { font-size: 13pt; font-weight: 700; margin-top: 28px; margin-bottom: 10px; color: #111; border-bottom: 1px solid #e0e0e0; padding-bottom: 4px; }
  h3 { font-size: 11pt; font-weight: 600; margin-top: 20px; margin-bottom: 6px; color: #222; }
  p { margin-bottom: 12px; }
  ul, ol { margin: 0 0 12px 20px; }
  li { margin-bottom: 4px; }
  code { font-family: 'Source Code Pro', monospace; font-size: 9pt; background: #f5f5f5; padding: 1px 4px; border-radius: 2px; }
  pre { background: #f5f5f5; padding: 12px 16px; border-radius: 4px; overflow-x: auto; margin-bottom: 12px; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #c0392b; padding-left: 14px; color: #555; margin: 12px 0; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 9.5pt; }
  th { background: #f0f0f0; font-weight: 600; text-align: left; padding: 6px 10px; border: 1px solid #ddd; }
  td { padding: 5px 10px; border: 1px solid #ddd; }
  tr:nth-child(even) td { background: #fafafa; }
  a { color: #c0392b; text-decoration: none; }
  hr { border: none; border-top: 1px solid #e0e0e0; margin: 24px 0; }
  .footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid #e0e0e0; font-size: 8.5pt; color: #888; }
  @media print {
    body { padding: 0; max-width: 100%; }
    .no-print { display: none !important; }
    h2, h3 { page-break-after: avoid; }
    table, pre, blockquote { page-break-inside: avoid; }
  }
  .print-btn {
    display: inline-flex; align-items: center; gap: 6px;
    background: #c0392b; color: #fff; border: none; border-radius: 4px;
    padding: 8px 16px; font-size: 10pt; font-family: sans-serif;
    cursor: pointer; margin-bottom: 24px;
  }
  .print-btn:hover { background: #a93226; }
</style>
</head>
<body>
<div class="site-header">
  <span class="site-name">AsbestosTrusts.org</span>
  <span class="report-id">${id}</span>
</div>
<button class="print-btn no-print" onclick="window.print()">⬇ Save as PDF</button>
${bodyHtml}
<div class="footer">
  Published by AsbestosTrusts.org — an independent public research platform. Data sourced from filed court documents, trust annual reports, and quarterly filings. This is not legal advice.
</div>
<script class="no-print">
  // Auto-trigger print dialog when opened from download link
  if (window.location.search.includes('print=1')) { window.addEventListener('load', () => setTimeout(() => window.print(), 400)); }
<\/script>
</body>
</html>`;
      res.set("Content-Type", "text/html; charset=utf-8");
      res.set("Cache-Control", "public, max-age=3600");
      res.send(html);
    } catch { res.status(500).json({ error: "Failed to generate PDF page" }); }
  });

  // /api/reports/:id — report metadata only
  app.get("/api/reports/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const index = (await fetchReportsIndex()) as { reports?: ReportEntry[] } | null;
      const entry = index?.reports?.find((r: ReportEntry) => r.id === id);
      if (!entry) { res.status(404).json({ error: "Report not found" }); return; }
      res.set("Cache-Control", "public, max-age=3600");
      res.json(entry);
    } catch { res.status(500).json({ error: "Failed to fetch report metadata" }); }
  });
}
