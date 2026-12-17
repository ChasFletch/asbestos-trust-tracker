import ledger from "@/data/trustLedgerIndex.json";

export const csvPath = "/data/trust_figures.csv";

export function CoverageSentence() {
  return (
    <p className="mb-2 max-w-3xl text-sm">
      This tracker covers {ledger.coverage} trust records and reports a documented remaining-assets
      floor of {Number(ledger.floor).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })} across
      {" "}{ledger.balanceCount} records with positive balances in its <a className="underline" href="/data#coverage">
        {ledger.floorAsOf} mixed-source compilation</a>.
    </p>
  );
}

export function PaymentTimeline({ trustName }: { trustName: string }) {
  const history = ledger.history[trustName as keyof typeof ledger.history] ?? [];
  return (
    <section aria-labelledby="payment-timeline" className="bg-card border border-border/50 rounded-lg p-5 mb-6">
      <h2 id="payment-timeline" className="font-semibold mb-3">Documented payment percentage history</h2>
      {history.length ? (
        <div className="overflow-x-auto">
          <table className="text-left text-sm w-full">
            <thead><tr>{["As of", "Percentage", "Application", "Source"].map(label =>
              <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead>
            <tbody>{history.map(event => (
              <tr key={[event.date, event.url, event.percentage, event.scope].join("|")} className="border-t">
                <td className="p-2 whitespace-nowrap">{event.date}</td>
                <td className="p-2">{event.percentage}%</td>
                <td className="p-2">{event.scope}</td>
                <td className="p-2"><a className="underline" href={event.url}>Primary source</a></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="text-sm">The ledger has no dated, source-confirmed payment rate for this trust.</p>}
    </section>
  );
}

export default function Data() {
  return (
    <article className="container max-w-3xl py-10 space-y-6">
      <h1 className="text-3xl font-semibold">Trust figure dataset</h1>
      <p>Download the tracker’s recorded figures with their field-level sources, dates, Git history, and verification outcomes.</p>
      <p><a href={csvPath} download className="underline font-semibold">Download the provenance ledger (CSV)</a></p>
      <section id="coverage" className="space-y-2">
        <h2 className="text-xl font-semibold">Coverage and calculation</h2>
        <p>The <a className="underline" href={ledger.floorSource}>source inventory for {ledger.floorAsOf}</a> preserves each balance and the tracker’s calculation.</p>
        <p>The floor sums each trust’s recorded net assets across different reporting dates. It includes figures from secondary compilations. Each netAssets row in the CSV identifies the figure available for review. The tracker’s <a className="underline" href="/provenance">figure history</a> records revisions to the total.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Reading the ledger</h2>
        <p>VERIFIED identifies a value supported by the cited primary. STALE identifies a supported value with a source date more than twelve months before the audit. MISMATCH records a different comparable value for human review. UNSOURCED identifies a gap in permitted evidence. ACCESS_FAILED records an unsuccessful retrieval.</p>
        <p>The repository value and the source value have separate columns. The source date describes the period or notice identified in the scope column. A blank source date means the applicability date is unknown.</p>
        <p>Latest recorded figure change: <time dateTime={ledger.modified}>{ledger.modified}</time>. The dataset license has not been established.</p>
      </section>
    </article>
  );
}
