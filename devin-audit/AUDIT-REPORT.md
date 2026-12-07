# Code Audit — ChasFletch/asbestos-trust-tracker

**Date:** 2026-12-07
**Scope:** read-only audit of the repository at `main` (HEAD `782bf8e`). No existing files were modified; nothing was deployed or pushed to `main`.

## Summary

This repository is the codebase behind AsbestosTrusts.org, a TypeScript/Node.js application (Express server, React client, Vite SSR, tRPC API, Drizzle/MySQL persistence) that publishes a primary-sourced database of U.S. asbestos bankruptcy trusts: per-trust net assets, payment percentages, cumulative payouts, source citations, news briefs, research reports, and two special non-operating research records. Trust figures are maintained as JSON (`client/src/data/trust-figures.json`) and the site's stated strategy depends on being machine-readable and citable by AI systems, so structured-data accuracy and figure freshness are first-class concerns. The audit covered security, data integrity, dependencies, correctness, structured data, attribution, performance, and accessibility. The most serious exposure is a set of unauthenticated PACER endpoints that can drive billable court-record retrieval with the site's own credentials; the most damaging data-integrity theme is that public financial figures exist in several hardcoded copies that have already diverged from the canonical JSON and from each other.

Counts by severity: **1 critical, 4 high, 7 medium, 5 low** (17 findings). "Checked and clean" areas are listed at the end.

---

## Critical

### C1. PACER document-pull endpoints are publicly invocable and can spend the site's PACER credentials

**Evidence:**

`server/pacerRoutes.ts:156-159`
```ts
export function registerPacerRoutes(app: Express) {
  // POST /api/pacer/pull — pull a single document
  app.post("/api/pacer/pull", async (req, res) => {
```
The `/api/pacer/pull`, `/api/pacer/pull-queue` (line 180), and `/api/pacer/status` (line 210) handlers are registered with no authentication, authorization, or rate-limit middleware anywhere in `registerPacerRoutes`, yet they authenticate to PACER with env credentials and fetch documents:

`server/pacerRoutes.ts:19-27`
```ts
  const username = process.env.PACER_USERNAME;
  const password = process.env.PACER_PASSWORD;
  ...
    body: JSON.stringify({ loginId: username, password, redactFlag: "1" }),
```
`server/pacerRoutes.ts:120-121`
```ts
const docResp = await fetch(docUrl, {
  headers: { "Cookie": `PacerToken=${token}` },
```

**Impact:** Any anonymous internet client can trigger PACER authentication and billable document pulls (PACER charges per page) using the operator's account, or probe `/api/pacer/status` to confirm credentials exist.

**Suggested fix:** Gate all PACER routes behind the same admin/cron authentication used elsewhere, add rate limits and a spending cap, and treat the endpoints as operator-only tooling.

---

## High

### H1. Sessions are signed with an empty HS256 key when `JWT_SECRET` is unset

**Evidence:**

`server/_core/env.ts:3`
```ts
  cookieSecret: process.env.JWT_SECRET ?? "",
```
`server/_core/sdk.ts:156-158`
```ts
  private getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
```
`server/_core/sdk.ts:193-195`
```ts
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setExpirationTime(expirationSeconds)
      .sign(secretKey);
```
There is no fail-fast validation that `JWT_SECRET` is non-empty anywhere in `server/_core/env.ts` or startup.

**Impact:** In any deployment missing `JWT_SECRET`, admin session cookies (one-year validity, `ONE_YEAR_MS`) are signed with a publicly known empty key, so anyone can forge an admin session — silently, with no startup warning.

**Suggested fix:** Refuse to start (or refuse to sign/verify sessions) when `JWT_SECRET` is empty in production, and add a startup assertion.

### H2. Production runtime reads canonical trust data from mutable GitHub `main`, not from the deployed build

**Evidence:**

`server/dataRoutes.ts:7-17`
```ts
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_REPO}/main`;
...
const TRUST_FIGURES_RAW_URL = `${GITHUB_RAW_BASE}/client/src/data/trust-figures.json`;
...
const CACHE_TTL_MS = 60 * 1000; // 1 minute; source data is maintained independently on GitHub
```
`server/dataRoutes.ts:106-107`
```ts
      console.error("[dataRoutes] GitHub fetch failed, returning cached or null:", err);
      return cachedFigures;
```

**Impact:** The data the deployed site serves can change at any time without a build, review, or deploy — so the code and data validated together at release can silently diverge in production, and a GitHub outage degrades the site to a possibly-days-old cache or nulls.

**Suggested fix:** Bundle the reviewed JSON into the deployment artifact (or pin fetches to an immutable commit SHA) so each deploy serves exactly the data it was validated with.

### H3. Hardcoded fallback financial figures diverge from the canonical JSON — and from each other

**Evidence:**

Canonical data — `client/src/data/trust-figures.json:5`
```json
    "remainingAssetsPoint": 16097458607,
```

Server fallback — `server/routers.ts:161-164`
```ts
        remainingLow: agg.remainingAssetsPoint ?? 16018528449,
        remainingHigh: agg.remainingAssetsHigh ?? 21742138783,
        remainingLabel: `$${(agg.remainingAssetsPoint ?? 16018528449).toLocaleString()} documented floor`,
        paidOut: agg.cumulativePayoutsBottomUp ?? agg.cumulativePayoutsPoint ?? 30033989206,
```

Homepage fallback — `client/src/pages/Home.tsx:112-123`
```tsx
  const remaining = agg?.remainingLow ?? 15987271944;
  ...
  const lastUpdated = figures?.asOf ?? "2026-08-16";
```

Embed fallback — `client/src/pages/EmbedClock.tsx:21-31`
```tsx
  const remaining = agg?.remainingLow ?? 16033489279;
  ...
  const lastUpdated = figures?.asOf ?? "2026-09-01";
```

DebtClock component default — `client/src/components/DebtClock.tsx:338`
```tsx
export function DebtClockBillboard({ ..., paidOutDocumented = 15132028204, paidOutEstimatedRemainder = 8867971796, trustsWithCumulativePaidFiled = 11, ...}
```
(canonical values in the JSON aggregate are `cumulativePayoutsDocumented: 17124219757` and `trustsWithCumulativePaidFiled: 12`).

**Impact:** On any load failure, slow render, or embed use, visitors and downstream embedders see stale dollar figures that differ depending on which page or component failed — the three "remaining assets" fallbacks alone span ~$170M and all predate the canonical 16,097,458,607 floor.

**Suggested fix:** Eliminate hardcoded financial fallbacks entirely (render an explicit unavailable state), or generate them mechanically from `trust-figures.json` at build time so only one copy exists.

### H4. Published Imerys research-record source package diverges from the approved bundle and its displayed SHA-256; the invariant test currently fails

**Evidence:**

Displayed hash — `client/src/data/researchRecords.ts:53-55`
```ts
    label: "Claim-to-source register (Markdown)",
    href: "/research-records/imerys-sources.md",
    sha256: "fb90df3a8a269e72f8c7114c73f5eee406f2139626223e711ee916c6aa189c07",
```
Invariant — `server/researchRecordPublication.test.ts:26-28`
```ts
      expect(sha256(bundled)).toBe(hash);
      expect(sha256(publicCopy)).toBe(hash);
      expect(readFileSync(publicCopy)).toEqual(readFileSync(bundled));
```
Actual divergence — the public copy was edited: `client/public/research-records/imerys-sources.md:155` reads
```md
**Source:** Imerys **D.I. 2864, filed January 28, 2021**, ... interested-party hosting.** \[20, removed\]
```
while the approved bundled copy `client/src/data/research-records/imerys-sources.md:155` reads `**[20]`** and line 202 retains `[20]: REMOVED (blocklisted host; see entry above)`, which the public copy drops entirely. `sha256sum` confirms: bundled `fb90df3a…07`, public `73987dec…ab`. `pnpm test` fails this test on a clean checkout.

**Impact:** The claim-to-source register the public downloads is not the reviewed/approved file, and the SHA-256 shown on the page as a verification guarantee does not match the bytes served — a broken provenance control on a site whose core value is source integrity.

**Suggested fix:** Re-sync the public copy to the approved bundle (or re-approve both copies together), and fix the failing test before any further publication.

---

## Medium

### M1. Machine-readable JSON-LD hardcodes a fixed `dateModified` and stale financial answers

**Evidence:**

`client/src/ssr/prefetch.ts:229` — every trust detail page, regardless of when its data last changed:
```ts
          "dateModified": "2026-10-17",
```
`client/src/ssr/prefetch.ts:386-390` — FAQ answers embed figures as frozen prose:
```ts
... "As of September 24, 2026, the documented remaining-assets floor of the U.S. asbestos bankruptcy trust system is $16,097,458,607 ...
... our bottom-up estimate of cumulative payouts since 1988 is $30,033,989,206 ...
```

**Impact:** These machine-consumed facts are duplicates of `trust-figures.json` rather than derived from it — the FAQ already says "September 24, 2026" while the dataset `asOf` is `2026-10-08` — so every future data update silently makes the structured data wrong until someone hand-edits TypeScript.

**Suggested fix:** Generate FAQ answer text and `dateModified` programmatically from `trust-figures.json` (and per-trust change dates) at build/render time.

### M2. Trust detail pages declare each trust a schema.org `GovernmentService`

**Evidence:**

`client/src/ssr/prefetch.ts:233-236`
```ts
          "about": {
            "@type": "GovernmentService",
            "name": jsonTrust.name,
```

**Impact:** Asbestos bankruptcy trusts are private trust funds established under §524(g) plans, not government-provided services, so the most important pages carry a factually wrong machine type for the AI consumers the site is targeting.

**Suggested fix:** Use a correct type (e.g. `Organization`/`FinancialProduct` with an `additionalType` or descriptive `description`) for the trust entity.

### M3. The advertised `SearchAction` target parameter is not implemented

**Evidence:**

`client/index.html:529-532`
```html
      "potentialAction": {
        "@type": "SearchAction",
        "target": "https://asbestostrusts.org/trusts?q={search_term_string}",
        "query-input": "required name=search_term_string"
```
`client/src/pages/Trusts.tsx:143-149` — the trusts index keeps filter state locally only:
```tsx
  const [sortKey, setSortKey] = useState<SortKey>("netAssets");
  ...
  const [filterStatus, setFilterStatus] = useState("active");
```
No `URLSearchParams`/`q` handling exists anywhere in `Trusts.tsx`.

**Impact:** Crawlers and AI agents are directed to a search URL that silently ignores the query, so machine visitors following the site's own structured data get unfiltered results.

**Suggested fix:** Implement the `q` query parameter on `/trusts` (or remove the `SearchAction` declaration).

### M4. Trust index accessibility: unassociated labels, non-keyboard row expansion, unlabeled icon button

**Evidence:**

`client/src/pages/Trusts.tsx:313-315`
```tsx
            <label className="text-xs text-muted-foreground uppercase tracking-wider">Status</label>
            <select
              value={filterStatus}
```
(no `htmlFor`/`id` — same pattern for Source and payment-range inputs at lines 325-348)

`client/src/pages/Trusts.tsx:449-450`
```tsx
                className="grid ... cursor-pointer ..."
                onClick={() => toggleExpand(trust.id)}
```
(expandable rows are `div`s — no `button`/`href`, no `tabIndex`, no keyboard handler)

`client/src/pages/Trusts.tsx:124-125`
```tsx
      <button className="text-muted-foreground/40 hover:text-muted-foreground transition-colors" onClick={e => e.stopPropagation()}>
        <Info size={11} />
```
(icon-only button with no `aria-label`)

**Impact:** Screen-reader users get unlabeled controls and keyboard-only users cannot expand or sort trust rows at all on the site's main data table.

**Suggested fix:** Associate labels with `htmlFor`/`id`, make rows keyboard-operable (real buttons or `role="button"` with `tabIndex`/key handlers plus `aria-expanded`), and add an `aria-label` to icon-only buttons.

### M5. Hero background asset is chosen after hydration, so mobile clients download the wrong 618 KB image first

**Evidence:**

`client/src/components/DebtClock.tsx:95-98`
```ts
function useViewportWidth() {
  const [w, setW] = useState(1024);
  useEffect(() => {
    const update = () => setW(window.innerWidth);
```
`client/src/components/DebtClock.tsx:344` / `469`
```tsx
  const billBg = isMobile || isTablet ? BILL_BG_MOBILE : BILL_BG;
  ...
          backgroundImage: `url("${billBg}")`,
```
`client/public/debtclock-bg.jpg` is ~618 KB and `debtclock-bg-mobile.jpg` is ~310 KB.

**Impact:** SSR/first paint always uses the desktop-width default, so mobile clients (the LCP-sensitive case) fetch the 618 KB desktop image and then swap to the 310 KB mobile one after hydration — paying both downloads and delaying the largest visual element.

**Suggested fix:** Select the asset with CSS media queries (or a `<picture>`/`image-set` with preload) so the correct image is chosen before first paint.

### M6. Test pipeline runs on Vite 5 while production builds on Vite 7

**Evidence:**

`package.json:106-108`
```json
    "vite": "^7.1.7",
    "vite-plugin-manus-runtime": "0.0.59",
    "vitest": "^2.1.4"
```
`pnpm-lock.yaml:8955` and `8965` — both majors are installed:
```yaml
  vite@5.4.20(@types/node@24.7.0)(lightningcss@1.30.1):
  ...
  vite@7.1.9(@types/node@24.7.0)(jiti@2.6.1)(lightningcss@1.30.1)(tsx@4.20.6):
```
`pnpm-lock.yaml:8980-8983` — Vitest resolves against Vite 5:
```yaml
  vitest@2.1.9(@types/node@24.7.0)(lightningcss@1.30.1):
    dependencies:
      '@vitest/expect': 2.1.9
      '@vitest/mocker': 2.1.9(vite@5.4.20(@types/node@24.7.0)(lightningcss@1.30.1))
```

**Impact:** Every test executes through a different Vite transform/plugin pipeline (v5) than the production build (v7), so build-time breakage or plugin behavior differences can pass the full suite — the test suite is not validating what ships.

**Suggested fix:** Upgrade Vitest to a release that supports Vite 7 so tests and builds share one major toolchain.

### M7. Sitewide "updated weekly" freshness claims are static while the data snapshot is two months old

**Evidence:**

`client/src/pages/About.tsx:21`
```tsx
          The site is designed to be citable. Our data is structured with Dataset schema markup, available as a downloadable CSV, and updated weekly from trust websites and court filings.
```
`client/src/components/SiteFooter.tsx:56`
```tsx
            Data updated weekly. Source classifications: (a) filed document · (b) secondary · (c) estimate
```
`client/src/pages/Home.tsx:190`
```tsx
              Live Data — Updated Weekly
```
`client/src/data/trust-figures.json:3`
```json
  "asOf": "2026-10-08",
```

**Impact:** At the audit date (2026-12-07) the data snapshot is 60 days old yet every page asserts weekly freshness, and because the claim is hardcoded prose it can never correct itself — exactly the kind of stale claim AI citers will repeat.

**Suggested fix:** Replace the static claim with a freshness statement derived from `trust-figures.json` (e.g. "snapshot as of {asOf}"), so the site never asserts freshness the data doesn't have.

---

## Low

### L1. `og:image` is supported by the SSR head serializer but never populated on any page

**Evidence:**

`client/src/ssr/prefetch.ts:18-21` declares the fields:
```ts
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogImageAlt?: string;
```
but no producer in `prefetch.ts` (or anywhere else — `ogImage` appears only in the type declaration and the serializer in `server/_core/vite.ts:33-55`) ever assigns them, and `client/index.html` has no static `og:image` fallback.

**Impact:** Every link preview and AI-citation card for the site renders with no image, weakening exactly the citation surface the site is optimized for.

**Suggested fix:** Add a static default `og:image` in `index.html` and populate per-page images where useful.

### L2. Dead `ComponentShowcase` page contains a broken `/components` breadcrumb

**Evidence:**

`client/src/pages/ComponentShowcase.tsx:854`
```tsx
              <BreadcrumbLink href="/components">
```
No route references `ComponentShowcase` in `client/src/App.tsx` (imports/routes at lines 10-43) and no `/components` route exists anywhere in the router.

**Impact:** An orphaned 870-line component file ships in the bundle source, and if ever routed its own breadcrumb links to a 404 — dead code plus a broken internal reference.

**Suggested fix:** Delete the unused showcase page (or wire it up with a working breadcrumb).

### L3. Sitemap `lastmod` values are manually maintained and already wrong

**Evidence:**

`client/public/sitemap.xml:139` — all 55 trust pages carry:
```xml
    <loc>https://asbestostrusts.org/trusts/narco-asbestos-trust</loc>
    <lastmod>2026-10-17</lastmod>
```
while `trust-figures.json` content was corrected on 2026-11-01 (commit `e62f725`, e.g. the Maremont payment-rate correction at `client/src/data/trust-figures.json:263`: `"paymentPctTimingNote": "The notice states that 34.0% is effective with the September 2026 payment of claims..."`). Also `sitemap.xml:38-39` lists `<lastmod>2026-09-03</lastmod>` for the Owens-Illinois brief whose own date is `2026-08-29` (`client/src/data/newsBriefs.ts` — `owens-illinois-payment-percentage-increase` entry `date: "2026-08-29"`).

**Impact:** Crawlers are told pages are older or newer than they really are, which misdirects recrawl prioritization for the pages whose freshness matters most.

**Suggested fix:** Generate the sitemap from data dates at build time instead of hand-editing `lastmod` values.

### L4. 50 MB JSON/urlencoded bodies accepted globally on every route

**Evidence:**

`server/_core/index.ts:36-38`
```ts
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
```

**Impact:** Every endpoint — including unauthenticated public ones — will buffer up to 50 MB per request into memory before routing, a cheap resource-exhaustion amplifier for no public feature that needs it.

**Suggested fix:** Drop the global limit to a small default and raise it only on the specific upload routes that need it.

### L5. Deprecated `seed.mjs` is still executable and internally inconsistent on the Manville payment rate

**Evidence:**

`seed.mjs:73`
```js
  { id:"manville", ..., paymentPct:5.6, paymentPctEffective:"2021-02-01", ...
```
Canonical value — `client/src/data/trust-figures.json` (Manville record): `"paymentPctEffective": "2026-09-02"` (rate 5.6 effective September 2, 2026, notice September 3). The script's own header warns it "will OVERWRITE the DB with potentially stale data" (lines 8-10) and its payment-history block still labels the 5.1% rate "Restoration post-COVID — current rate" (`seed.mjs:118`).

**Impact:** The file is self-documented as dangerous yet remains runnable, and even its partially updated rows pair the new 5.6% rate with the old 2021 effective date — a footgun that can re-corrupt the database metadata in one command.

**Suggested fix:** Delete `seed.mjs` or replace its contents with a hard failure pointing at the current bootstrap procedure.

---

## Checked and clean

Areas examined with no problem found:

- **Hardcoded secrets:** regex scan for AWS/Google/OpenAI/GitHub/Slack keys, private-key blocks, and crawler-token shapes across the repo (excluding dependencies) found only test fixtures (`vdrcrawl_test-token` in `server/verifieddr/verifieddrCrawler.test.ts`) and environment-variable *references* — no committed credentials.
- **Scheduled-job endpoints:** all `/api/scheduled/*` handlers are cron-authenticated (`server/operationsPilot.ts:665-676`, `requireCron` rejects non-cron callers with 403); they are not open.
- **Structured data validity:** the `application/ld+json` graph in `client/index.html` parses as valid JSON and includes `Dataset`, `WebSite`, `Organization`, `LegalService`, and `Person` entities; `client/public/sitemap.xml` is well-formed XML.
- **Sitemap coverage:** all 55 sitemap trust URLs resolve to real trust or research-record slugs (including `imerys-talc-america-proposed-trust` and `whittaker-clark-daniels-bankruptcy-estate` via `researchRecords.ts`), and all report URLs match `reports/index.json` — no broken sitemap targets found.
- **robots.txt:** present, allows crawling, references the sitemap, and disallows only admin API paths (`client/public/robots.txt`).
- **Attribution:** news/report pages render `ArticleAuthorshipReviewBox`, which explicitly states that designated-reviewer status does not assert article-specific review (`client/src/components/ArticleAuthorshipReviewBox.tsx:91-92`); research records state plainly "Research was prepared by Manus. No attorney is credited as reviewing this specific record" (`client/src/pages/ResearchRecordDetail.tsx:104`); funding by Danziger & De Llano, LLP is disclosed in the footer and About page. No false-attribution patterns found.
- **Aggregate internal consistency:** the sum of per-trust `netAssets` in `trust-figures.json` equals the aggregate `remainingAssetsPoint` of 16,097,458,607, and the bottom-up payout components sum correctly.
- **TODO/FIXME census:** no actionable TODO/FIXME/HACK comments exist in runtime `client/`, `server/`, `shared/`, or scripts; the only hits are three scaffold `TODO` strings embedded in `template.json` templates (lines 12-14) and one false-positive `XXX` inside a lockfile integrity hash.
- **Debug collector:** `client/public/__manus__/debug-collector.js` is development-only — `vite.config.ts:81-83` returns HTML unchanged in production — so it is not a production privacy exposure.
- **Build health:** `pnpm check` (tsc) passes clean; `pnpm test` is 196/199 passing — one failure is the Imerys hash invariant reported as H4, and one is the environment-dependent `VERIFIEDDR_CRAWLER_TOKEN` test that requires a secret not present in CI by design.
- **SSR metadata plumbing:** canonical, OpenGraph, Twitter card, and article-time tags are generated per-route in `server/_core/vite.ts` with HTML escaping, and dehydrated state escapes `<` — no injection gap found in the SSR head path.

## Counts by severity

| Severity | Count |
|---|---|
| Critical | 1 |
| High | 4 |
| Medium | 7 |
| Low | 5 |
| **Total** | **17** |
