import { useState } from "react";
import { Link } from "wouter";

export default function Corrections() {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    trust: "",
    field: "",
    currentValue: "",
    correctValue: "",
    source: "",
    contact: "",
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // For now, open a pre-filled mailto — will be replaced with a tRPC endpoint
    const body = [
      `Trust: ${form.trust}`,
      `Field: ${form.field}`,
      `Current value on site: ${form.currentValue}`,
      `Correct value: ${form.correctValue}`,
      `Source/citation: ${form.source}`,
      `Contact: ${form.contact}`,
    ].join("\n");
    window.open(`mailto:corrections@asbestostrusts.org?subject=Data+Correction+—+${encodeURIComponent(form.trust)}&body=${encodeURIComponent(body)}`);
    setSubmitted(true);
  }

  return (
    <div className="container py-12 max-w-2xl">
      {/* Header */}
      <div className="mb-8">
        <div className="text-xs font-mono text-primary/70 uppercase tracking-widest mb-2">Data Integrity</div>
        <h1 className="font-display font-bold uppercase tracking-wider text-2xl mb-3">
          Correction Policy
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          AsbestosTrusts.org is committed to publishing only verifiable, source-cited data. When errors are identified — whether by users, researchers, or our own reconciliation process — we correct them promptly and document the change.
        </p>
      </div>

      <div className="space-y-8 text-sm leading-relaxed">
        {/* Policy */}
        <section className="space-y-4">
          <h2 className="font-display font-bold uppercase tracking-wider text-base text-foreground">Our Correction Process</h2>
          <div className="space-y-3 text-muted-foreground">
            <p>
              <strong className="text-foreground">1. Submission.</strong> Anyone may submit a correction using the form below. We require a primary source citation — a filed court document, trust annual report, or official trust notice. Corrections without a verifiable source will not be applied.
            </p>
            <p>
              <strong className="text-foreground">2. Review.</strong> Submitted corrections are reviewed against the cited source within 7 days. If the source confirms the error, the database is updated immediately.
            </p>
            <p>
              <strong className="text-foreground">3. Documentation.</strong> Every correction is logged in the <code className="text-xs bg-muted px-1 py-0.5 rounded">changes</code> array of our{" "}
              <a href="/api/trust-figures" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">trust-figures.json</a>{" "}
              data file with the date, field changed, old value, new value, and source citation. This creates a permanent, machine-readable audit trail.
            </p>
            <p>
              <strong className="text-foreground">4. Transparency.</strong> Significant corrections (those affecting aggregate figures by more than 1%) are also noted in the{" "}
              <Link href="/news" className="text-primary hover:underline no-underline">News feed</Link>.
            </p>
          </div>
        </section>

        {/* What we correct */}
        <section>
          <h2 className="font-display font-bold uppercase tracking-wider text-base text-foreground mb-3">What We Correct</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              ["Payment percentages", "Current and historical % figures for any trust"],
              ["Net asset balances", "Filed or secondary-sourced balance figures"],
              ["Trust status", "Active, deferral, or closed status changes"],
              ["Source citations", "Incorrect or missing docket numbers or report dates"],
              ["Administrator info", "Trust administrator name or contact changes"],
              ["Aggregate figures", "Changes to the documented floor or range"],
            ].map(([title, desc]) => (
              <div key={title} className="p-3 rounded border border-border/40 bg-card/40">
                <div className="font-semibold text-foreground text-xs mb-1">{title}</div>
                <div className="text-xs text-muted-foreground">{desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Form */}
        <section>
          <h2 className="font-display font-bold uppercase tracking-wider text-base text-foreground mb-3">Submit a Correction</h2>
          {submitted ? (
            <div className="p-6 rounded border border-[oklch(0.72_0.18_150)]/30 bg-[oklch(0.72_0.18_150)]/5 text-center">
              <div className="font-semibold text-foreground mb-1">Thank you — your submission has been received.</div>
              <p className="text-sm text-muted-foreground">We will review your correction and respond within 7 days. If the source confirms the error, the database will be updated and the change logged.</p>
              <button
                onClick={() => setSubmitted(false)}
                className="mt-4 text-xs text-primary hover:underline"
              >
                Submit another correction
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Trust Name *</label>
                  <input
                    required name="trust" value={form.trust} onChange={handleChange}
                    placeholder="e.g. W.R. Grace Asbestos PI Trust"
                    className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Field Being Corrected *</label>
                  <select
                    required name="field" value={form.field} onChange={handleChange}
                    className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                  >
                    <option value="">Select field…</option>
                    <option value="paymentPercentage">Payment percentage</option>
                    <option value="netAssets">Net asset balance</option>
                    <option value="status">Trust status</option>
                    <option value="sourceCitation">Source citation</option>
                    <option value="administrator">Administrator</option>
                    <option value="aggregate">Aggregate figure</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Current Value on Site</label>
                  <input
                    name="currentValue" value={form.currentValue} onChange={handleChange}
                    placeholder="What the site currently shows"
                    className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Correct Value *</label>
                  <input
                    required name="correctValue" value={form.correctValue} onChange={handleChange}
                    placeholder="What it should be"
                    className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Source / Citation *</label>
                <textarea
                  required name="source" value={form.source} onChange={handleChange}
                  placeholder="Filed document, trust website URL, docket number, or report citation. Corrections without a verifiable source cannot be applied."
                  rows={3}
                  className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground/70 uppercase tracking-wider mb-1">Your Name / Organization (optional)</label>
                <input
                  name="contact" value={form.contact} onChange={handleChange}
                  placeholder="For follow-up if needed"
                  className="w-full text-sm bg-secondary border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity active:scale-[0.97]"
              >
                Submit Correction
              </button>
            </form>
          )}
        </section>

        {/* Recent corrections */}
        <section className="border-t border-border/30 pt-6">
          <h2 className="font-display font-bold uppercase tracking-wider text-base text-foreground mb-3">Recent Corrections</h2>
          <div className="space-y-3 text-xs text-muted-foreground">
            {[
              { date: "2026-12-25", trust: "Leslie Controls, Inc. Asbestos Personal Injury Trust", change: "Net claimants’ equity corrected from $63,969,328 to $61,972,844 as of December 31, 2025. The earlier figure was the December 31, 2024 comparative column of the same statement. Together with the changes below, the documented remaining-assets floor moved from $16,097,458,607 to $16,373,087,546.", source: "Leslie Controls FY2025 special-purpose financial statements (Bankr. D. Del. 10-12199, Doc 825)" },
              { date: "2026-12-25", trust: "ACandS Asbestos Settlement Trust", change: "Proposed interim payment percentage updated from 2.89% to 2.43%. The Trust pays at 2.43% from the December 16, 2026 Proposal Date while TAC/FCR consent is pending; qualifying earlier releases are paid at 2.89%.", source: "ACandS Asbestos Settlement Trust, Notice dated December 16, 2026" },
              { date: "2026-12-25", trust: "Christy Refractories Asbestos PI Trust", change: "Payment percentage updated from 55% to 35%, effective November 2, 2026, with TAC and FCR consent. The record’s earlier source-conflict flag is resolved.", source: "Christy Refractories Asbestos PI Trust, Notice Regarding Payment Percentage (updated Dec. 15, 2026)" },
              { date: "2026-12-25", trust: "Eagle-Picher Industries PI Settlement Trust", change: "Payment percentage recorded at 37%, effective December 1, 2026, an increase from 35% per the claims processor’s notice. The record had shown no publicly reported rate since October 8, 2026.", source: "Claims Processing Facility, Inc., EPI Payment Percent Change 2026 (Dec. 1, 2026)" },
              { date: "2026-12-25", trust: "A & I Corporation Asbestos Bodily Injury Trust", change: "Status corrected from active to closed. The Trustee’s notice states that a petition to terminate on exhaustion of funds was filed May 9, 2019 and the final prorated distribution was made July 8, 2020. Active tracker records are now 53.", source: "A&I Corporation Asbestos Bodily Injury Trust, Notice Regarding Final Payments (Sept. 1, 2020)" },
              { date: "2026-12-25", trust: "United Gilsonite (UGL), T H Agriculture & Nutrition, and Duro Dyne trusts", change: "UGL net claimants’ equity updated from an FY2022 secondary figure ($16,044,821) to the filed FY2025 figure ($12,880,342). First located figures added for T H Agriculture & Nutrition ($233,635,441 at December 31, 2024) and Duro Dyne ($47,154,461 at December 31, 2024), each from a filed FY2024 report.", source: "UGL Doc 2418-1 (M.D. Pa. 5:11-bk-02032); THAN Doc 667-1 (S.D.N.Y. 08-14692); Duro Dyne Doc 1473 (D.N.J. 18-27963)" },
              { date: "2026-12-25", trust: "Official website links (29 trust records)", change: "Official-website links corrected or added after each site was loaded. Several published links did not resolve; the Combustion Engineering link led to a parked placeholder and the Quigley link led to an unrelated law firm’s website. Corrected links include quigleytrust.com, cetrust.org, g-itrust.com, yarwaytrust.com, ngcbitrust.org, congoleumtrust.com, kaisergypsumtrust.org and narcoasbestostrust.org.", source: "Each trust’s or claims processor’s own website, loaded Dec. 25, 2026" },
              { date: "2026-12-25", trust: "Claims administrator (20 trust records)", change: "Claims-administrator field corrected or added from each trust’s own contact page. Examples: Bondex, Eagle-Picher, Raytech, Keene and UGL are processed by Claims Processing Facility, Inc.; Flintkote, Owens-Illinois and Rapid-American by DCPF; Motors Liquidation, C.E. Thurston and Shook & Fletcher by Claims Resolution Management Corporation; the Western, Thorpe Insulation, Plant and J.T. Thorpe (CA) trusts are self-administered from a shared Reno office.", source: "Trust and claims-processor contact pages, loaded Dec. 25, 2026" },
              { date: "2026-10-31", trust: "Maremont Asbestos PI Trust", change: "Payment percentage corrected from 28.4% to 34.0%, effective with the September 2026 payment of claims. The correction preserves the notice’s TDP §4.3 limits: Shade Tree Mechanic Claims (Disease Level V) are not eligible for supplemental payments, and no supplemental payment is made below $250. The notice does not state a calendar effective date.", source: "Maremont Asbestos Personal Injury Trust, Notice Regarding Payment Percentage (Sept. 29, 2026)" },
              { date: "2026-10-31", trust: "United States Gypsum (USG) Asbestos Trust", change: "The unsupported January 1, 2006 effective date was removed. The official June 30, 2026 notice is now linked and labels 10% as an interim, consent-pending rate; qualifying claims transmitted by the notice’s cutoff retain 11%. The notice does not establish final adoption.", source: "USG Asbestos Personal Injury Settlement Trust, Payment Percentage Notice (June 30, 2026)" },
              { date: "2026-10-08", trust: "API, Inc. Asbestos Settlement Trust", change: "Payment Sum Percentage updated from 22% to 44% for Claims approved on or after September 1, 2026. Enhanced Claims have distinct treatment and are not covered by the general rate.", source: "API Trust, Notices from the Trustee (Sept. 1, 2026)" },
              { date: "2026-10-08", trust: "T H Agriculture & Nutrition (THAN) Asbestos PI Trust", change: "Payment Percentage updated from 15% to 16.3% for claims in the FIFO Payment Queue, effective September 1, 2026. Claims previously paid at 15% receive supplemental payments under TDP §4.3.", source: "THAN Trust, Notice Regarding Payment Percentage" },
              { date: "2026-10-08", trust: "Raytech (Raymark) Trust", change: "Payment percentage added: 1.35% Pro-rata Percentage, effective November 14, 2024 (previously unreported).", source: "Raytech Trust, Notice of Pro-Rata Percentage Increase (Nov. 19, 2024)" },
              { date: "2026-10-08", trust: "Keene Creditors Trust", change: "Payment percentage added: 1.05%, effective October 24, 2024 (previously unreported).", source: "Keene Creditors Trust, Notice of Payment Percentage Increase (Oct. 28, 2024)" },
              { date: "2026-10-08", trust: "Burns and Roe Personal Injury Settlement Trust", change: "Payment percentage added: 36.87%, effective March 13, 2024 (previously unreported). Disease Level I cash-discount claims are excluded and paid at Scheduled Value.", source: "Burns and Roe Trust, Payment Percentage Adjustment (Mar. 13, 2024)" },
              { date: "2026-10-08", trust: "Brauer 524(g) Asbestos Trust", change: "Payment percentage added: 9.5%, effective April 1, 2023 (previously unreported).", source: "Brauer Trust, Resolution of the Trustee, TAC, and Futures Representative" },
              { date: "2026-10-08", trust: "Quigley Company Asbestos PI Trust", change: "Single 13.3% value replaced with two separate rates: 13.3% for Non-Releasing and 3.3% for Releasing Asbestos PI Claimants, both effective October 30, 2025. Neither is a trust-wide rate.", source: "Quigley Trust, Notice (Nov. 10, 2025)" },
              { date: "2026-10-08", trust: "Kaiser Asbestos PI Trust", change: "10.6% is now labeled an interim, consent-pending applied rate beginning February 5, 2025, while the proposed decrease remains subject to TAC and FCR consent. It is not described as final.", source: "Kaiser Trust, Notice of Request for Consent to Decrease Payment Percentage (Feb. 5, 2025)" },
              { date: "2026-10-08", trust: "Duro Dyne Asbestos Personal Injury Trust", change: "Payment percentage added: 20% current applied rate. 40% is shown only as a proposed rate and is not published as the operating rate.", source: "Duro Dyne Trust, Notice Regarding Payment Percentage (July 10, 2026)" },
              { date: "2026-10-08", trust: "A & I Corporation Asbestos Bodily Injury Trust", change: "Current-rate field remains unreported. A separate historical note records that 8.46% was the prorated final distribution on July 8, 2020 after funds were exhausted, not an operating payment rate.", source: "A&I Trust, Notice Regarding Final Payments (Sept. 1, 2020)" },
              { date: "2026-10-08", trust: "Eagle-Picher Industries PI Settlement Trust", change: "Unsupported current 35% replaced with “not publicly reported.” The accessible official administrator page publishes no current percentage; historical 33% material is not current-rate proof.", source: "Claims Processing Facility, EPI Trust page (reviewed Oct. 7, 2026)" },
              { date: "2026-10-08", trust: "A-Best Products Asbestos Trust", change: "18% replaced with “not publicly reported.” The 2020 official notice announced intended action to reduce 21% to 18% on or about September 1, 2020, but does not confirm implementation.", source: "A-Best Trust, Notice of Trustee Action to Adjust Payment Percentage (2020)" },
              { date: "2026-09-24", trust: "Leslie Controls, Inc. Asbestos Personal Injury Trust", change: "Net claimants’ equity added as $63,969,328 as of December 31, 2025, replacing an unquantified record. The documented remaining-assets floor increased from $16,033,489,279 across 43 records to $16,097,458,607 across 44 records. This is a filed, mixed-date floor—not a current total for all U.S. trusts.", source: "Leslie Controls FY2025 Special-Purpose Financial Statements, Bankr. D. Del. 10-12199 (CSS) Doc 825 (filed Apr. 20, 2026), Statement of Net Claimants’ Equity p. 4" },
              { date: "2026-08-29", trust: "Owens-Illinois Asbestos Personal Injury Trust", change: "Payment percentage corrected from an erroneous structured 100% value to 65%, effective August 19, 2026. The correction follows a trust-issued notice stating that the Trustees increased the rate from 50% to 65%; claimants previously paid at a lower percentage are eligible for supplemental payments under TDP §4.3.", source: "Owens-Illinois Trust, Notice re: O-I Payment Percentage Increase (Aug. 19, 2026)" },
              { date: "2026-08-29", trust: "Manville Personal Injury Settlement Trust", change: "Net claimants’ equity updated from $539,260,000 to $570,516,505 as of June 30, 2026. The tracker’s cumulative series updated to $5,343,613,806 on 1,041,171 liquidated claims; the source label now makes clear that this is liquidated value rather than a pure cash-paid total.", source: "Manville Q2 2026 Financial Statements, S.D.N.Y. Doc 4480 (filed July 27, 2026)" },
              { date: "2026-08-16", trust: "Site-wide canonical figures", change: "llms.txt, FAQ structured data, and homepage/server fallbacks re-synced to current data: remaining-assets floor $15,987,271,944; cumulative payouts $30,020,097,653 bottom-up; 55 tracked records / 42 with located figures; payment-percentage range 0.7%–100%; largest documented balance W.R. Grace $1,829,172,468 (filed).", source: "trust-figures.json as of 2026-08-16" },
              { date: "2026-08-16", trust: "Hercules Chemical Co. and United Gilsonite (UGL) trusts", change: "Two trusts added from verified research-corpus records: Hercules Chemical ($4,018,899; 2.0% eff. 2022-10-17) and UGL ($16,044,821; 3.35% eff. 2024-04-11), both Verus-administered. Remaining-assets floor $15,967,208,224 → $15,987,271,944.", source: "Research corpus followup_dim08 (FY2022 figures)" },
              { date: "2026-08-16", trust: "Per-claimant statistics", change: "New Methodology section and llms.txt note document that no public per-claimant trust-count or total-recovery statistic exists (RAND TR-872 p. xvii), with the three measured figures (Garlock 22 trusts/~$600K; Ableman 18 filed; ILR 2024 ~13 qualified) presented with provenance and vintage caveats.", source: "Sourcing audit 2026-08-16; Ableman reprint verified verbatim" },
              { date: "2026-07-27", trust: "Kaiser Aluminum & Chemical Asbestos PI Trust", change: "Payment percentage corrected from 100% to 10.6% (interim, consent-pending rate applied from Feb. 5, 2025, down from 15.5%; an earlier version of this entry said 18.1%). Net assets corrected from $200M to $308.8M (2022 annual report).", source: "Kaiser Asbestos PI Trust 2022 Annual Report" },
              { date: "2026-07-27", trust: "Quigley Company Asbestos PI Trust", change: "Net assets corrected from $100M to $597.8M (2022 annual report). Payment percentage removed (not publicly documented).", source: "Quigley Company Asbestos PI Trust 2022 Annual Report" },
              { date: "2026-07-27", trust: "ASARCO LLC Asbestos Claims Settlement Trust", change: "Net assets corrected from $280M to $735.9M (2022 annual report). Previous $280M figure was incorrectly transplanted from NARCO pre-buyout data.", source: "ASARCO Asbestos PI Settlement Trust 2022 Annual Report" },
              { date: "2026-07-27", trust: "Garlock Sealing Technologies Asbestos PI Trust", change: "Payment percentage removed. Garlock uses a Matrix Settlement Value (MSV) structure — individual payment percentages are not published.", source: "Garlock Sealing Technologies Settlement Trust Distribution Procedures" },
            ].map((c, i) => (
              <div key={i} className="p-3 rounded border border-border/30 bg-card/30">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-muted-foreground/50">{c.date}</span>
                  <span className="font-semibold text-foreground/80">{c.trust}</span>
                </div>
                <p className="mb-1">{c.change}</p>
                <p className="text-muted-foreground/50 italic">Source: {c.source}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
