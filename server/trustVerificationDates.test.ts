import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import figures from "../client/src/data/trust-figures.json";

vi.mock("./dataRoutes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./dataRoutes")>();
  return { ...actual, fetchTrustFigures: vi.fn() };
});
import { fetchTrustFigures } from "./dataRoutes";
import { appRouter } from "./routers";

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

describe("record verification dates versus subset dataset revision", () => {
  it("does not turn the December 31 subset revision into per-record verification for any of the 55 rows", async () => {
    vi.mocked(fetchTrustFigures).mockResolvedValue(figures);
    const caller = appRouter.createCaller({ user: null, req: {}, res: {} } as any);
    for (const row of figures.trusts as Array<Record<string, any>>) {
      const result = await caller.trustFigures.bySlug({ slug: slugify(row.name) });
      expect(result, row.name).not.toBeNull();
      expect(result?.dataAsOf, row.name).toBe(row.dataAsOf ?? null);
      expect(result?.datasetAsOf, row.name).toBe("2026-12-31");
    }
    expect(fetchTrustFigures).toHaveBeenCalledTimes(55);
  });

  it("preserves Eagle-Picher's held rate/balance and does not claim new verification", async () => {
    vi.mocked(fetchTrustFigures).mockResolvedValue(figures);
    const caller = appRouter.createCaller({ user: null, req: {}, res: {} } as any);
    expect(await caller.trustFigures.bySlug({ slug: "eagle-picher-industries-pi-settlement-trust" })).toMatchObject({
      netAssets: 298142186, assetsAsOf: "2022-12-31", paymentPercentage: null,
      dataAsOf: null, datasetAsOf: "2026-12-31",
    });
    const source = readFileSync(resolve(process.cwd(), "client/src/pages/TrustDetail.tsx"), "utf8");
    expect(source).toContain("Dataset revision:");
    expect(source).toContain("not a record-verification date");
    expect(source).toContain(") : trust.dataAsOf ? (");
    expect(source).toContain(") : trust.datasetAsOf && (");
  });

  it("preserves historical payout-age calculations independently of verification claims", async () => {
    vi.mocked(fetchTrustFigures).mockResolvedValue(figures);
    const caller = appRouter.createCaller({ user: null, req: {}, res: {} } as any);
    for (const slug of ["celotex-asbestos-settlement-trust", "united-states-gypsum-usg-asbestos-trust"]) {
      const row = await caller.trustFigures.bySlug({ slug });
      expect(row?.dataAsOf).toBeNull();
      expect(Number(row!.datasetAsOf!.slice(0, 4)) - Number(row!.cumulativePaidAsOf!.slice(0, 4))).toBeGreaterThan(15);
    }
    const source = readFileSync(resolve(process.cwd(), "client/src/pages/TrustDetail.tsx"), "utf8");
    expect(source).toContain("historicalSourceAge(trust.cumulativePaidAsOf, trust.dataAsOf ?? trust.datasetAsOf)");
    expect(source).toContain("{cumulativePaidSourceAge && (");
  });
});
