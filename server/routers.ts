import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { fetchTrustFigures, fetchReportsIndex } from "./dataRoutes";
import {
  addNewsItem,
  addPaymentHistoryEntry,
  getAllPaymentHistory,
  getAllTrusts,
  getVisibleNews,
  getNewsByTrust,
  markTrustStale,
  updateAggregate,
  updateTrust,
  upsertTrustFromPipeline,
} from "./db";
import { getDb } from "./db";
import { operationsPilots, sourceRegistry } from "../drizzle/schema";
import { HISTORICAL_SOURCE_BACKLOG } from "../shared/historicalSourceBacklog";
import { LIVING_TRACKER_PILOT_ID, nextScheduledMonitoringCheck, sourceAccessAgeLabel } from "./operationsPilot";

// ── JSON-first trust helpers ─────────────────────────────────────────────────
// trust-figures.json is the single source of truth for financials.
// DB retains supplementary metadata (administrator, court, payment history).

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function loadJsonTrusts() {
  const data = (await fetchTrustFigures()) as any;
  return {
    asOf: (data?.asOf ?? null) as string | null,
    aggregate: data?.aggregate ?? {},
    trusts: (data?.trusts ?? []) as any[],
    changes: (data?.changes ?? []) as any[],
  };
}

async function buildTrustMergeMap() {
  const json = await loadJsonTrusts();
  const [dbTrusts, allHistory] = await Promise.all([getAllTrusts(), getAllPaymentHistory()]);

  const historyMap: Record<string, typeof allHistory> = {};
  for (const h of allHistory) {
    if (!historyMap[h.trustId]) historyMap[h.trustId] = [];
    historyMap[h.trustId].push(h);
  }

  const dbBySlug = new Map<string, (typeof dbTrusts)[number]>();
  for (const t of dbTrusts) {
    dbBySlug.set(t.id, t);
    dbBySlug.set(slugify(t.name), t);
    if (t.shortName) dbBySlug.set(slugify(t.shortName), t);
  }

  return { json, dbTrusts, dbBySlug, historyMap };
}

function mergeTrust(jsonTrust: any, dbTrust?: any, history?: any[]) {
  const slug = slugify(jsonTrust.name);
  return {
    id: slug,
    name: jsonTrust.name,
    shortName: jsonTrust.shortName ?? jsonTrust.name.split(" ").slice(0, 3).join(" "),
    company: (jsonTrust as any).company ?? dbTrust?.company ?? null,
    established: jsonTrust.established ?? dbTrust?.established ?? null,
    administrator: (jsonTrust as any).administrator ?? dbTrust?.administrator ?? null,
    court: (jsonTrust as any).court ?? dbTrust?.court ?? null,
    docket: (jsonTrust as any).docket ?? dbTrust?.docket ?? null,
    // The reviewed dataset is authoritative for the official-site link; the
    // database value is only a fallback for records the dataset leaves blank.
    website: (jsonTrust as any).website ?? dbTrust?.website ?? null,
    // ── Financials: JSON is authoritative ──
    paymentPct: jsonTrust.paymentPercentage ?? null,
    paymentPctFB: (jsonTrust as any).paymentPercentageFB ?? null,
    paymentPctEffective: (jsonTrust as any).paymentPctEffective ?? dbTrust?.paymentPctEffective ?? null,
    paymentPctSourceUrl: (jsonTrust as any).paymentPercentageSourceUrl ?? null,
    netAssets: jsonTrust.netAssets ?? null,
    netAssetsAsOf: jsonTrust.assetsAsOf ?? null,
    netAssetsSource: jsonTrust.confidence === "filed" ? "a" : jsonTrust.confidence === "secondary" ? "b" : "c",
    netAssetsCitation: jsonTrust.assetsBasis ?? null,
    cumulativePaid: jsonTrust.cumulativePaid ?? dbTrust?.cumulativePaid ?? null,
    cumulativePaidAsOf: jsonTrust.cumulativePaidAsOf ?? null,
    cumulativePaidSource: jsonTrust.cumulativePaidSource ?? null,
    cumulativePaidSourceUrl: (jsonTrust as any).cumulativePaidSourceUrl ?? null,
    netAssetsCitationUrl: (jsonTrust as any).assetsBasisUrl ?? null,
    cumulativeClaims: (jsonTrust as any).cumulativeClaims ?? dbTrust?.cumulativeClaims ?? null,
    reportingFrequency: (jsonTrust as any).reportingFrequency ?? dbTrust?.reportingFrequency ?? null,
    status: jsonTrust.status ?? "active",
    direction: (jsonTrust as any).direction ?? dbTrust?.direction ?? null,
    confidence: jsonTrust.confidence ?? "c",
    note: jsonTrust.note ?? null,
    isStale: dbTrust?.isStale ?? false,
    paymentHistory: history ?? [],
  };
}

// Admin guard middleware
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx });
});

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ── Trusts (JSON-first; DB supplies metadata + payment history) ─────────────
  trusts: router({
    list: publicProcedure.query(async () => {
      const { json, dbBySlug, historyMap } = await buildTrustMergeMap();
      return json.trusts.map((jt: any) => {
        const slug = slugify(jt.name);
        const db = dbBySlug.get(slug) ?? dbBySlug.get(jt.name.toLowerCase());
        return mergeTrust(jt, db, historyMap[db?.id ?? ""] ?? []);
      });
    }),

    byId: publicProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }) => {
        const { json, dbBySlug, historyMap } = await buildTrustMergeMap();
        const jt = json.trusts.find((t: any) => slugify(t.name) === input.id || t.name.toLowerCase() === input.id);
        if (!jt) throw new TRPCError({ code: "NOT_FOUND" });
        const db = dbBySlug.get(input.id) ?? dbBySlug.get(jt.name.toLowerCase());
        return mergeTrust(jt, db, historyMap[db?.id ?? ""] ?? []);
      }),

    bySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const { json, dbBySlug, historyMap } = await buildTrustMergeMap();
        const jt = json.trusts.find((t: any) => slugify(t.name) === input.slug || (t.shortName && slugify(t.shortName) === input.slug));
        if (!jt) return null;
        const db = dbBySlug.get(input.slug) ?? dbBySlug.get(jt.name.toLowerCase());
        return mergeTrust(jt, db, historyMap[db?.id ?? ""] ?? []);
      }),
  }),

  // ── Aggregate (JSON-first) ─────────────────────────────────────────────────
  aggregate: router({
    current: publicProcedure.query(async () => {
      const { asOf, aggregate: agg, trusts } = await loadJsonTrusts();
      const activeTrustsTracked = trusts.filter((trust) => trust.status === "active" || trust.status === "active_deferral").length;
      return {
        remainingLow: agg.remainingAssetsPoint ?? 16018528449,
        remainingHigh: agg.remainingAssetsHigh ?? 21742138783,
        remainingLabel: `$${(agg.remainingAssetsPoint ?? 16018528449).toLocaleString()} documented floor`,
        paidOut: agg.cumulativePayoutsBottomUp ?? agg.cumulativePayoutsPoint ?? 30033989206,
        paidOutLabel: `$${(agg.cumulativePayoutsBottomUp ?? agg.cumulativePayoutsPoint ?? 30033989206).toLocaleString()} paid to claimants (bottom-up estimate)`,
        totalActiveTrusts: activeTrustsTracked || 54,
        totalTrustsHistoricallyEstablished: agg.trustsHistoricallyEstablishedEstimated ?? 60,
        paidOutDocumented: agg.cumulativePayoutsDocumented ?? 0,
        paidOutEstimatedRemainder: agg.cumulativePayoutsEstimatedRemainder ?? 0,
        trustsWithCumulativePaidFiled: agg.trustsWithCumulativePaidFiled ?? 0,
        paidOutBottomUp: agg.cumulativePayoutsBottomUp ?? null,
        paidOutBottomUpFiled: agg.cumulativePayoutsBottomUpFiled ?? null,
        paidOutBottomUpSecondary: agg.cumulativePayoutsBottomUpSecondary ?? null,
        paidOutBottomUpResidual: agg.cumulativePayoutsBottomUpResidual ?? null,
        paidOutBottomUpAsOf: agg.cumulativePayoutsBottomUpAsOf ?? null,
        methodology: "Aggregate remaining based on net asset figures from trust annual reports and quarterly filings. Sources classified as (a) filed court document, (b) secondary source citing primary, (c) estimate or inference. See methodology page for full details.",
        asOfNote: `Mixed 2021–${asOf?.substring(0, 4) ?? "2026"} as-of dates across trusts; see trust-figures.json for per-trust sources.`,
        isCurrent: true,
      };
    }),
  }),

  // ── Public historical-source recovery status ─────────────────────────────
  // The dashboard deliberately exposes research progress, not unverified trust
  // facts. It reads only the reviewed worklist and public registry metadata.
  operations: router({
    recoveryDashboard: publicProcedure.query(async () => {
      const db = await getDb();
      const generatedAt = new Date();
      const [pilot] = db
        ? await db.select().from(operationsPilots).where(eq(operationsPilots.id, LIVING_TRACKER_PILOT_ID)).limit(1)
        : [];
      const monitoringSchedulePaused = pilot?.status !== "active";
      const trustSlugs = HISTORICAL_SOURCE_BACKLOG.map((item) => item.trustSlug);
      const rows = db
        ? await db.select().from(sourceRegistry).where(and(
          eq(sourceRegistry.pilotId, LIVING_TRACKER_PILOT_ID),
          inArray(sourceRegistry.trustSlug, trustSlugs),
          eq(sourceRegistry.isActive, true),
        ))
        : [];
      const sourcesByTrust = new Map(rows.map((row) => [row.trustSlug, row]));
      const accessRepairSlugs = ["bondex-specialty-products-holding-corp-trust", "maremont-asbestos-pi-trust"];
      const accessRepairRows = db
        ? await db.select().from(sourceRegistry).where(and(
          eq(sourceRegistry.pilotId, LIVING_TRACKER_PILOT_ID),
          inArray(sourceRegistry.trustSlug, accessRepairSlugs),
          eq(sourceRegistry.isActive, true),
        ))
        : [];

      const items = HISTORICAL_SOURCE_BACKLOG.map((item) => {
        const source = sourcesByTrust.get(item.trustSlug);
        const hasAccessIssue = Boolean(source && (source.failureCount > 0 || (source.lastStatusCode !== null && source.lastStatusCode >= 400)));
        const status = hasAccessIssue
          ? "access_attention"
          : source?.lastSuccessfulCheckAt
            ? "monitored"
            : "registered";
        return {
          ...item,
          status,
          monitoredSourceUrl: source?.sourceUrl ?? null,
          sourceClass: source?.sourceClass ?? null,
          checkCadence: source?.checkCadence ?? null,
          retrievalNotes: source?.retrievalNotes ?? null,
          lastCheckedAt: source?.lastCheckedAt ?? null,
          lastSuccessfulCheckAt: source?.lastSuccessfulCheckAt ?? null,
          sourceAccessAge: sourceAccessAgeLabel(source?.lastSuccessfulCheckAt, generatedAt),
          // An expired or completed pilot must never present a hypothetical
          // recheck time as an active authorization.
          nextScheduledCheckAt: source && !monitoringSchedulePaused ? nextScheduledMonitoringCheck(source.checkCadence, generatedAt) : null,
          archiveRecheckOn: item.archiveRecheckOn,
          lastStatusCode: source?.lastStatusCode ?? null,
          failureCount: source?.failureCount ?? 0,
        };
      });

      return {
        generatedAt,
        pilotEndsOn: "2026-10-05",
        pilotStatus: pilot?.status ?? "completed",
        monitoringSchedulePaused,
        monthlyResearchCapMinutes: 150,
        items,
        accessRepairs: accessRepairRows.map((source) => {
          const reachable = Boolean(source.lastSuccessfulCheckAt) && source.failureCount === 0;
          return {
            trustSlug: source.trustSlug,
            trustName: source.trustName,
            sourceUrl: source.sourceUrl,
            status: reachable ? "monitored" : "registered",
            checkCadence: source.checkCadence,
            lastCheckedAt: source.lastCheckedAt,
            lastSuccessfulCheckAt: source.lastSuccessfulCheckAt,
            sourceAccessAge: sourceAccessAgeLabel(source.lastSuccessfulCheckAt, generatedAt),
            nextScheduledCheckAt: !monitoringSchedulePaused ? nextScheduledMonitoringCheck(source.checkCadence, generatedAt) : null,
            retrievalNotes: source.retrievalNotes,
          };
        }),
        summary: {
          total: items.length,
          monitored: items.filter((item) => item.status === "monitored").length,
          accessAttention: items.filter((item) => item.status === "access_attention").length,
          registered: items.filter((item) => item.status === "registered").length,
        },
      };
    }),
  }),

  // ── News ────────────────────────────────────────────────────────────────────
  // ── Trust Figures (GitHub JSON) ─────────────────────────────────────────────
  trustFigures: router({
    summary: publicProcedure.query(async () => {
      try {
        const data = await fetchTrustFigures() as any;
        if (!data) return { asOf: null, topTrusts: [] };
        // Sort trusts by netAssets descending, take top 8
        const sorted = [...(data.trusts ?? [])]
          .filter((t: any) => t.netAssets && t.netAssets > 0)
          .sort((a: any, b: any) => (b.netAssets ?? 0) - (a.netAssets ?? 0))
          .slice(0, 8)
          .map((t: any) => ({
            name: t.shortName ?? t.name,
            netAssets: t.netAssets as number,
            assetsAsOf: t.assetsAsOf as string | null,
            confidence: t.confidence as string,
          }));
        return {
          asOf: (data.asOf ?? null) as string | null,
          topTrusts: sorted,
        };
      } catch {
        return { asOf: null, topTrusts: [] };
      }
    }),
    allTrusts: publicProcedure.query(async () => {
      try {
        const data = await fetchTrustFigures() as any;
        if (!data) return { asOf: null, trusts: [] };
        const trusts = (data.trusts ?? []).map((t: any) => ({
          name: t.name as string,
          shortName: (t.shortName ?? t.name.split(' ').slice(0, 3).join(' ')) as string,
          commonName: (t.commonName ?? null) as string | null,
          netAssets: (t.netAssets ?? null) as number | null,
          assetsAsOf: (t.assetsAsOf ?? null) as string | null,
          assetsBasis: (t.assetsBasis ?? null) as string | null,
          assetsAvailability: (t.assetsAvailability ?? null) as string | null,
          paymentPercentage: (t.paymentPercentage ?? null) as number | null,
          paymentPctEffective: (t.paymentPctEffective ?? null) as string | null,
          paymentPctAsOf: (t.paymentPctAsOf ?? null) as string | null,
          paymentPctPaymentCycle: (t.paymentPctPaymentCycle ?? null) as string | null,
          paymentPctTimingStatus: (t.paymentPctTimingStatus ?? null) as string | null,
          paymentPctTimingNote: (t.paymentPctTimingNote ?? null) as string | null,
          paymentPctAvailability: (t.paymentPctAvailability ?? null) as string | null,
          paymentPctAvailabilityNote: (t.paymentPctAvailabilityNote ?? null) as string | null,
          paymentPctNoticePublishedAt: (t.paymentPctNoticePublishedAt ?? null) as string | null,
          paymentPctImplementationStatus: (t.paymentPctImplementationStatus ?? null) as string | null,
          paymentPctImplementationNote: (t.paymentPctImplementationNote ?? null) as string | null,
          paymentPctScopeNote: (t.paymentPctScopeNote ?? null) as string | null,
          paymentPctHistoricalNote: (t.paymentPctHistoricalNote ?? null) as string | null,
          paymentPctHistoricalSourceUrl: (t.paymentPctHistoricalSourceUrl ?? null) as string | null,
          paymentPctPresentation: (t.paymentPctPresentation ?? null) as string | null,
          paymentPercentageLabel: (t.paymentPercentageLabel ?? null) as string | null,
          paymentPercentageFBLabel: (t.paymentPercentageFBLabel ?? null) as string | null,
          paymentPercentageSource: (t.paymentPercentageSource ?? null) as string | null,
          paymentPercentageSourceUrl: (t.paymentPercentageSourceUrl ?? null) as string | null,
          paymentPercentageFBSourceUrl: (t.paymentPercentageFBSourceUrl ?? null) as string | null,
          paymentPctSourceStatus: (t.paymentPctSourceStatus ?? null) as string | null,
          status: (t.status ?? 'active') as string,
          confidence: (t.confidence ?? 'c') as string,
          note: (t.note ?? null) as string | null,
          cumulativePaid: (t.cumulativePaid ?? null) as number | null,
          cumulativePaidAsOf: (t.cumulativePaidAsOf ?? null) as string | null,
          cumulativePaidSource: (t.cumulativePaidSource ?? null) as string | null,
          cumulativePaidCalculation: (t.cumulativePaidCalculation ?? null) as string | null,
          cumulativePaidSourceUrl: (t.cumulativePaidSourceUrl ?? null) as string | null,
          cumulativePaidSourceUrlType: (t.cumulativePaidSourceUrlType ?? null) as string | null,
          cumulativeClaims: (t.cumulativeClaims ?? null) as number | null,
          established: (t.established ?? null) as number | null,
          paymentPercentageFB: (t.paymentPercentageFB ?? null) as number | null,
          assetsBasisUrl: (t.assetsBasisUrl ?? null) as string | null,
        }));
        return {
          asOf: (data.asOf ?? null) as string | null,
          trusts,
        };
      } catch {
        return { asOf: null, trusts: [] };
      }
    }),
    bySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        try {
          const data = await fetchTrustFigures() as any;
          if (!data) return null;
          // Slugify helper (mirrors client-side)
          const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          const trust = (data.trusts ?? []).find((t: any) =>
            slugify(t.name) === input.slug ||
            (t.shortName && slugify(t.shortName) === input.slug)
          );
          if (!trust) return null;
          const slug = slugify(trust.name);
          const changes = (data.changes ?? []).filter((c: any) =>
            slugify(c.trust) === slug ||
            slugify(c.trust) === input.slug ||
            (trust.shortName && slugify(c.trust) === slugify(trust.shortName)) ||
            c.trust === trust.name
          );
          return {
            name: trust.name as string,
            shortName: (trust.shortName ?? trust.name) as string,
            commonName: (trust.commonName ?? null) as string | null,
            netAssets: (trust.netAssets ?? null) as number | null,
            assetsAsOf: (trust.assetsAsOf ?? null) as string | null,
            assetsBasis: (trust.assetsBasis ?? null) as string | null,
            assetsAvailability: (trust.assetsAvailability ?? null) as string | null,
            dataAsOf: (trust.dataAsOf ?? data.asOf ?? null) as string | null,
          paymentPercentage: (trust.paymentPercentage ?? null) as number | null,
          status: (trust.status ?? 'active') as string,
          confidence: (trust.confidence ?? 'c') as string,
          note: (trust.note ?? null) as string | null,
          established: (trust.established ?? null) as number | null,
          cumulativePaid: (trust.cumulativePaid ?? null) as number | null,
          cumulativePaidAsOf: (trust.cumulativePaidAsOf ?? null) as string | null,
          cumulativePaidSource: (trust.cumulativePaidSource ?? null) as string | null,
          cumulativePaidCalculation: (trust.cumulativePaidCalculation ?? null) as string | null,
          cumulativePaidExplanation: (trust.cumulativePaidExplanation ?? null) as any,
          cumulativePaidSourceUrl: (trust.cumulativePaidSourceUrl ?? null) as string | null,
          cumulativePaidSourceUrlType: (trust.cumulativePaidSourceUrlType ?? null) as string | null,
          netAssetsConfidence: (trust.netAssetsConfidence ?? null) as string | null,
          paymentPctConfidence: (trust.paymentPctConfidence ?? null) as string | null,
          assetsBasisUrl: (trust.assetsBasisUrl ?? null) as string | null,
          // Fields needed by TrustDetail page
          scheduledValues: (trust.scheduledValues ?? null) as any,
          hasDiseaseLevelScheduledValueMatrix: (trust.hasDiseaseLevelScheduledValueMatrix ?? null) as boolean | null,
          paymentPercentageBasisLabel: (trust.paymentPercentageBasisLabel ?? null) as string | null,
          claimMechanics: (trust.claimMechanics ?? null) as any,
          claimsActivity: (trust.claimsActivity ?? null) as any,
          filingWindows: (trust.filingWindows ?? null) as any,
          paymentPercentageSource: (trust.paymentPercentageSource ?? null) as string | null,
          paymentPercentageSourceUrl: (trust.paymentPercentageSourceUrl ?? null) as string | null,
          paymentPercentageFBSourceUrl: (trust.paymentPercentageFBSourceUrl ?? null) as string | null,
          paymentPctSourceStatus: (trust.paymentPctSourceStatus ?? null) as string | null,
          paymentPctEffective: (trust.paymentPctEffective ?? null) as string | null,
          paymentPctAsOf: (trust.paymentPctAsOf ?? null) as string | null,
          paymentPctTimingStatus: (trust.paymentPctTimingStatus ?? null) as string | null,
          paymentPctTimingNote: (trust.paymentPctTimingNote ?? null) as string | null,
          paymentPctAvailability: (trust.paymentPctAvailability ?? null) as string | null,
          paymentPctAvailabilityNote: (trust.paymentPctAvailabilityNote ?? null) as string | null,
          paymentPctNoticePublishedAt: (trust.paymentPctNoticePublishedAt ?? null) as string | null,
          paymentPctImplementationStatus: (trust.paymentPctImplementationStatus ?? null) as string | null,
          paymentPctImplementationNote: (trust.paymentPctImplementationNote ?? null) as string | null,
          paymentPctScopeNote: (trust.paymentPctScopeNote ?? null) as string | null,
          paymentPctHistoricalNote: (trust.paymentPctHistoricalNote ?? null) as string | null,
          paymentPctHistoricalSourceUrl: (trust.paymentPctHistoricalSourceUrl ?? null) as string | null,
          paymentPctPresentation: (trust.paymentPctPresentation ?? null) as string | null,
          paymentPercentageLabel: (trust.paymentPercentageLabel ?? null) as string | null,
          paymentPercentageFBLabel: (trust.paymentPercentageFBLabel ?? null) as string | null,
          subAccounts: (Array.isArray(trust.subAccounts) ? trust.subAccounts : null) as any[] | null,
          paymentPercentageFB: (trust.paymentPercentageFB ?? null) as number | null,
          rateSource: (trust.rateSource ?? null) as string | null,
          tdpCaveat: (trust.tdpCaveat ?? null) as string | null,
          direction: (trust.direction ?? null) as string | null,
          company: (trust.company ?? null) as string | null,
          court: (trust.court ?? null) as string | null,
          docket: (trust.docket ?? null) as string | null,
          website: (trust.website ?? null) as string | null,
          administrator: (trust.administrator ?? null) as string | null,
          reportingFrequency: (trust.reportingFrequency ?? null) as string | null,
          changes: changes.map((c: any) => ({
              date: c.date as string,
              type: c.type as string,
              detail: c.detail as string,
              source: (c.source ?? null) as string | null,
            })),
          };
        } catch {
          return null;
        }
      }),
  }),
  trustFiguresExtra: router({
    reportsIndex: publicProcedure.query(async () => {
      try {
        const data = await fetchReportsIndex() as any;
        if (!data) return { reports: [] };
        return {
          reports: (data.reports ?? []).map((r: any) => ({
            id: r.id as string,
            title: r.title as string,
            date: r.date as string,
            asOf: (r.asOf ?? null) as string | null,
            path: (r.path ?? null) as string | null,
            summary: (r.summary ?? null) as string | null,
            highlights: (r.highlights ?? []) as string[],
          })),
        };
      } catch {
        return { reports: [] };
      }
    }),
  }),
  news: router({
    list: publicProcedure
      .input(z.object({
        limit: z.number().min(1).max(100).default(20),
        category: z.enum(["payment_change", "annual_report", "court_filing", "trust_news", "system_update"]).optional(),
      }).optional())
      .query(async ({ input }) => {
        return getVisibleNews(input?.limit ?? 20, input?.category);
      }),
    byTrust: publicProcedure
      .input(z.object({
        trustId: z.string(),
        trustName: z.string(),
        limit: z.number().min(1).max(10).default(5),
      }))
      .query(async ({ input }) => {
        return getNewsByTrust(input.trustId, input.trustName, input.limit);
      }),
  }),

  // ── Admin ───────────────────────────────────────────────────────────────────
  admin: router({
    // Internal-only view of source access and the remaining historical-document
    // recovery queue. It does not grant a new monitoring or publication authority.
    sourceRecoveryMonitor: adminProcedure.query(async () => {
      const db = await getDb();
      const generatedAt = new Date();
      if (!db) {
        return {
          generatedAt,
          pilot: null,
          registry: { totalActive: 0, reachableActive: 0, accessNeedsAction: 0, retiredFailures: 0 },
          recoveryBacklog: [],
          retiredFailures: [],
        };
      }

      const [[pilot], activeSources, inactiveSources] = await Promise.all([
        db.select().from(operationsPilots).where(eq(operationsPilots.id, LIVING_TRACKER_PILOT_ID)).limit(1),
        db.select().from(sourceRegistry).where(and(
          eq(sourceRegistry.pilotId, LIVING_TRACKER_PILOT_ID),
          eq(sourceRegistry.isActive, true),
        )),
        db.select().from(sourceRegistry).where(and(
          eq(sourceRegistry.pilotId, LIVING_TRACKER_PILOT_ID),
          eq(sourceRegistry.isActive, false),
        )),
      ]);

      const sourcesByTrust = new Map(activeSources.map((source) => [source.trustSlug, source]));
      const activeAccessIssues = activeSources.filter((source) =>
        source.failureCount > 0 || source.lastSuccessfulCheckAt === null || (source.lastStatusCode !== null && source.lastStatusCode >= 400),
      );
      const retiredFailures = inactiveSources
        .filter((source) => source.failureCount > 0 || (source.lastStatusCode !== null && source.lastStatusCode >= 400))
        .sort((a, b) => b.failureCount - a.failureCount || (a.trustName ?? "").localeCompare(b.trustName ?? ""));

      return {
        generatedAt,
        pilot: pilot
          ? {
              status: pilot.status,
              startDate: pilot.startDate,
              endDate: pilot.endDate,
              timezone: pilot.timezone,
              monitoringSchedulePaused: pilot.status !== "active",
            }
          : null,
        registry: {
          totalActive: activeSources.length,
          reachableActive: activeSources.length - activeAccessIssues.length,
          accessNeedsAction: activeAccessIssues.length,
          retiredFailures: retiredFailures.length,
        },
        recoveryBacklog: HISTORICAL_SOURCE_BACKLOG.map((item) => {
          const source = sourcesByTrust.get(item.trustSlug);
          return {
            rank: item.rank,
            trustSlug: item.trustSlug,
            trustName: item.trustName,
            focus: item.focus,
            historicalCutoff: item.historicalCutoff,
            currentEvidence: item.currentEvidence,
            noChargeResearchPath: item.noChargeResearchPath,
            archiveRecheckOn: item.archiveRecheckOn,
            monitoredSourceUrl: source?.sourceUrl ?? null,
            sourceClass: source?.sourceClass ?? null,
            checkCadence: source?.checkCadence ?? null,
            lastCheckedAt: source?.lastCheckedAt ?? null,
            lastSuccessfulCheckAt: source?.lastSuccessfulCheckAt ?? null,
            sourceAccessAge: sourceAccessAgeLabel(source?.lastSuccessfulCheckAt, generatedAt),
            sourceReachable: Boolean(source?.lastSuccessfulCheckAt) && source?.failureCount === 0,
            documentRecoveryStatus: "unresolved",
          };
        }),
        retiredFailures: retiredFailures.map((source) => ({
          id: source.id,
          trustName: source.trustName,
          trustSlug: source.trustSlug,
          sourceUrl: source.sourceUrl,
          sourceClass: source.sourceClass,
          failureCount: source.failureCount,
          lastCheckedAt: source.lastCheckedAt,
          lastError: source.lastError,
          retrievalNotes: source.retrievalNotes,
        })),
      };
    }),

    // Update a single trust field
    updateTrust: adminProcedure
      .input(
        z.object({
          id: z.string(),
          paymentPct: z.number().optional(),
          paymentPctEffective: z.string().optional(),
          netAssets: z.number().nullable().optional(),
          netAssetsAsOf: z.string().nullable().optional(),
          netAssetsSource: z.enum(["a", "b", "c"]).optional(),
          netAssetsCitation: z.string().nullable().optional(),
          direction: z.enum(["up", "down", "stable"]).optional(),
          notes: z.string().nullable().optional(),
          isStale: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await updateTrust(id, data);
        return { success: true };
      }),

    // Add payment history entry
    addPaymentHistory: adminProcedure
      .input(
        z.object({
          trustId: z.string(),
          pct: z.number(),
          effective: z.string(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await addPaymentHistoryEntry(input);
        return { success: true };
      }),

    // Update aggregate snapshot
    updateAggregate: adminProcedure
      .input(
        z.object({
          remainingLow: z.number(),
          remainingHigh: z.number(),
          remainingLabel: z.string(),
          paidOut: z.number(),
          paidOutLabel: z.string(),
          totalActiveTrusts: z.number(),
          methodology: z.string().optional(),
          asOfNote: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await updateAggregate(input);
        return { success: true };
      }),

    // Bulk ingest from Kimi K3 pipeline JSON
    bulkIngest: adminProcedure
      .input(
        z.object({
          trusts: z
            .array(
              z.object({
                id: z.string(),
                name: z.string(),
                shortName: z.string().optional(),
                company: z.string().optional(),
                administrator: z.string().optional(),
                paymentPct: z.number().nullable().optional(),
                paymentPctEffective: z.string().nullable().optional(),
                netAssets: z.number().nullable().optional(),
                netAssetsAsOf: z.string().nullable().optional(),
                netAssetsSource: z.enum(["a", "b", "c"]).optional(),
                netAssetsCitation: z.string().nullable().optional(),
                direction: z.enum(["up", "down", "stable"]).optional(),
                notes: z.string().nullable().optional(),
              })
            )
            .optional(),
          aggregate: z
            .object({
              remainingLow: z.number(),
              remainingHigh: z.number(),
              remainingLabel: z.string(),
              paidOut: z.number(),
              paidOutLabel: z.string(),
              totalActiveTrusts: z.number(),
              asOfNote: z.string().optional(),
            })
            .optional(),
          paymentHistory: z
            .array(
              z.object({
                trustId: z.string(),
                pct: z.number(),
                effective: z.string(),
                notes: z.string().optional(),
              })
            )
            .optional(),
          newsItems: z
            .array(
              z.object({
                title: z.string(),
                summary: z.string().optional(),
                url: z.string().optional(),
                source: z.string().optional(),
                publishedAt: z.string().optional(),
                trustId: z.string().optional(),
                category: z
                  .enum(["payment_change", "annual_report", "court_filing", "research", "general"])
                  .optional(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ input }) => {
        const results = { trusts: 0, paymentHistory: 0, newsItems: 0, aggregate: false };
        if (input.trusts) {
          for (const t of input.trusts) {
            await upsertTrustFromPipeline(t as any);
            results.trusts++;
          }
        }
        if (input.paymentHistory) {
          for (const h of input.paymentHistory) {
            await addPaymentHistoryEntry(h);
            results.paymentHistory++;
          }
        }
        if (input.newsItems) {
          for (const n of input.newsItems) {
            await addNewsItem({
              ...n,
              publishedAt: n.publishedAt ? new Date(n.publishedAt) : undefined,
              isVisible: true,
            } as any);
            results.newsItems++;
          }
        }
        if (input.aggregate) {
          await updateAggregate(input.aggregate as any);
          results.aggregate = true;
        }
        return results;
      }),

    // Add news item
    addNews: adminProcedure
      .input(
        z.object({
          title: z.string(),
          summary: z.string().optional(),
          url: z.string().optional(),
          source: z.string().optional(),
          publishedAt: z.string().optional(),
          trustId: z.string().optional(),
          category: z
            .enum(["payment_change", "annual_report", "court_filing", "research", "general"])
            .optional(),
        })
      )
      .mutation(async ({ input }) => {
        await addNewsItem({
          ...input,
          publishedAt: input.publishedAt ? new Date(input.publishedAt) : undefined,
          isVisible: true,
        } as any);
        return { success: true };
      }),

    // Mark trust stale
    markStale: adminProcedure
      .input(z.object({ id: z.string(), isStale: z.boolean() }))
      .mutation(async ({ input }) => {
        await markTrustStale(input.id, input.isStale);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
