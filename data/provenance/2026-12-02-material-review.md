# Material figure review, December 2, 2026

The review revisited 41 of the prior draft’s 633 observations with missing or inaccessible sources. Primary evidence resolved 38 observations. Three retain an explicit gap between what the repository field describes and what the source establishes.

| Measure | Prior draft | This draft |
| --- | ---: | ---: |
| VERIFIED | 87 | 110 |
| MISMATCH | 8 | 15 |
| STALE | 132 | 140 |
| UNSOURCED | 593 | 567 |
| ACCESS_FAILED | 40 | 28 |

The 112 populated operating-trust fields for payment rates, net assets, initial funding and cumulative payouts previously had 28 VERIFIED, 3 MISMATCH, 27 STALE, 37 UNSOURCED and 17 ACCESS_FAILED. They now have 30 VERIFIED, 4 MISMATCH, 27 STALE, 34 UNSOURCED and 17 ACCESS_FAILED. The twelve newly sourced proposed-plan rows comprise ten financial terms and two document versions. They sit outside operating figures and totals. Identifiers, repository values and Git change dates match the prior draft across all 860 rows.

## Findings for review

- **Manville.** The June 30, 2026 filing supports net claimants’ equity of $570,516,505 and cumulative Trust liquidated claims of $5,343,613,806. Exhibit III includes $16,420,048 in unpaid offers. The documented series does not establish total cash paid. The first-quarter filing independently supports the legacy March equity balance of $539,264,338. Its $5,329,722,253 liquidated figure leaves the historical cash-paid description unresolved.
- **NARCO.** The agreement specified $1,325,000,000 before adjustment. Honeywell paid $1,327,153,783 on January 30, 2023. The 2023 year-end net claimants’ equity was $1,338,048,924. The funding change entry and the legacy balance fallback each require review for a distinct reason. For FY2025, the trust reports $775,354,754 and $128,664,750 in two claim categories. The tracker’s $904,019,504 combines them. A directly reported combined figure remains unlocated.
- **Payment history.** Manville’s filing places implementation of the initial 10% rate on February 21, 1995, concurrence for 7.5% in March 2008, and the 4.3% reduction on April 28, 2020. The trustees approved the 2021 return to 5.1% on February 15 and the claims system implemented it on February 17. All four dates differ from the corresponding seed dates. The filing supports three other changes only to the month. A December 1, 2017 administrator notice documents C.E. Thurston’s 50% rate at that time. Its current rate remains unconfirmed.
- **Imerys and Cyprus.** Four free court-filed documents dated January 20, 2026 support all ten scoped terms and both document versions in the proposed-trust record. Among them are a $195 million note principal conditional on effectiveness, a $280 million aggregate insurance-payment obligation, and separate XL amounts with distinct recipients. The $1.25 million XL payment belongs to a non-debtor company. The filings do not establish completed payments or current trust balances.
- **Celotex.** The 2006 personal injury figure differs by $0.49. The filing gives $575,393,617.51 and the repository expressly presents $575,393,618 to whole dollars. The discrepancy is recorded at the two original precisions.
- **Paddock.** The January 12, 2022 proposal contemplates $610 million, comprising $601.5 million cash and an $8.5 million note. A later court opinion dates plan effectiveness to July 8. Neither source substantiates the January 1 date or an actual transfer of the specified amount. The row remains UNSOURCED.

## Outstanding access and rights decisions

Ordinary source requests for Western Asbestos, Thorpe Insulation, Plant, J.T. Thorpe (California) and API returned HTTP 403. Current payment rates for those five remain ACCESS_FAILED. Public RECAP copies for W.R. Grace and Motors Liquidation supplied filing covers without the financial exhibits needed for the selected figures. The ten proposed funding terms are verified as to the January filing only. The dataset license remains undetermined. Editorial, legal and rights review remain pending.

## Evidence fingerprints

The original column hashes the fetched source bytes. The extract column hashes the redacted file in this branch. The manifest records the source URL and UTC retrieval time for each extract. Previously captured sources are included where they support a newly reviewed row.

| Evidence | Original SHA-256 | Extract SHA-256 |
| --- | --- | --- |
| [c-e-thurston-sons-asbestos-trust/2017-payment-notice-extract.txt](../../evidence/c-e-thurston-sons-asbestos-trust/2026-12-02_2017-payment-notice-extract.txt) | `ccf0b10fc79785c56718945a1622dd6c1a7f4b1eff475252fa8b9d602ee8511d` | `44d41d9d820ae7db2c52c67f4a549a0b92fa453b1ad47b7d68fff57977da49e8` |
| [celotex-asbestos-settlement-trust/source-extract-4b640770.txt](../../evidence/celotex-asbestos-settlement-trust/2026-12-02_source-extract-4b640770.txt) | `6d4bb4f36bf85a1a859c99f7444e4d668df6e9341649398ecc497613383ac36b` | `b83f24266a27370ae66034d207037b30818d13ede47899927bdfa726ae2ef886` |
| [imerys-proposed-trust/cyprus-plan-3676-extract.txt](../../evidence/imerys-proposed-trust/2026-12-02_cyprus-plan-3676-extract.txt) | `7e8eb452cdc1f747f913db36f96fb44fe0c42df9e25e6b5bb79090a7539bce14` | `ead1d873f61f272600201d8a19ec02fc4f72e6dad519b592f9342924e7614d87` |
| [imerys-proposed-trust/insurance-agreement-8070-5-extract.txt](../../evidence/imerys-proposed-trust/2026-12-02_insurance-agreement-8070-5-extract.txt) | `03d1f9c60d2ee69c024dd502f4abe33cdcf4fdfe4befe794f26f9387353207bd` | `33321921de58582639aa5ccefbf9e496bf7052c655218409d8cef74b54a3db65` |
| [imerys-proposed-trust/joint-plan-8070-extract.txt](../../evidence/imerys-proposed-trust/2026-12-02_joint-plan-8070-extract.txt) | `864bf52bc96d6d720228c928eee9883f558890ef1652a209c43cef26e15a64bd` | `5990709316384e608b3dab7b24e1c807b2f612d3865aa79c2086ae27f5f3dc10` |
| [imerys-proposed-trust/proposed-tdp-8070-1-extract.txt](../../evidence/imerys-proposed-trust/2026-12-02_proposed-tdp-8070-1-extract.txt) | `a13e5bb98f342c4bacd2a95bd2f0010f162a7277a4aeb9133d94e1f737c3c228` | `8af9dca5a210a8c2d364eb824a7f393c5d13e4a10585200e0cb308af821ab10b` |
| [manville-personal-injury-settlement-trust/february-2021-rate-extract.txt](../../evidence/manville-personal-injury-settlement-trust/2026-12-02_february-2021-rate-extract.txt) | `2ca19ac1453bcb68a8b88c104d5536bb661f629591c0ce1c95b4e1df6639f098` | `9bfffb420e442e17d7c32246996830732c851bff742e6cf2a1aa4f700ccef6a4` |
| [manville-personal-injury-settlement-trust/q1-financial-statement-extract.txt](../../evidence/manville-personal-injury-settlement-trust/2026-12-02_q1-financial-statement-extract.txt) | `c647217983d2ee1409ab854de636d34987848204a245a23912e2f1af1b2c4db2` | `ea89e7b5d386aea065c68b89e83f56fe491a95cbfba269cf5c2203bf02b08742` |
| [manville-personal-injury-settlement-trust/q2-financial-statement-extract.txt](../../evidence/manville-personal-injury-settlement-trust/2026-12-02_q2-financial-statement-extract.txt) | `2fb10922d57e587f7bb8255cb9b6ae12db17fec89803f07a570d02132c6178be` | `a0fd35417bf29535eb0db04504a4f52e4d87d13471b8c540eb79455900eba1eb` |
| [manville-personal-injury-settlement-trust/source-extract-1a3edf83.txt](../../evidence/manville-personal-injury-settlement-trust/2026-12-02_source-extract-1a3edf83.txt) | `b742bb0aa1cf0260f6e569420683d96d1aa5731715f733c968c66d503810fb6d` | `e25e44efecbaf437e27fe82d078a2b3f2980373928ebb639d08da6c66b79ac78` |
| [narco-asbestos-trust/2023-buyout-and-equity-extract.txt](../../evidence/narco-asbestos-trust/2026-12-02_2023-buyout-and-equity-extract.txt) | `633f142cc7680fed09c8e3e2ad2242a363b2c36253b27403bf65af1f423ce295` | `f942e286992a874fd68167cdfb428140c5182a149603c68c669537b27c56586e` |
| [narco-asbestos-trust/source-extract-72624345.txt](../../evidence/narco-asbestos-trust/2026-12-02_source-extract-72624345.txt) | `7aca38abfe9f88d087135e7a97d70646f2bcfecfa75639089a82ed3fbbcc9b44` | `a5d7cbf3d5107f39b6a1f05585e86e162751235e0ecbc0290678c878ec1c6529` |
| [paddock-enterprises-owens-illinois-asbestos-trust/plan-effective-date-extract.txt](../../evidence/paddock-enterprises-owens-illinois-asbestos-trust/2026-12-02_plan-effective-date-extract.txt) | `f285084bfd896fb656b30cde06592b24b9bca0d786e61243206febd5d4679cb7` | `e96d28b36ba34c587b958dd080d8cbd5a25fd592eefc8999a180922d2afb33b5` |
| [paddock-enterprises-owens-illinois-asbestos-trust/proposed-liquidation-analysis-extract.txt](../../evidence/paddock-enterprises-owens-illinois-asbestos-trust/2026-12-02_proposed-liquidation-analysis-extract.txt) | `237de4dd1f65f0830f57c37a8f88d0e1a1b1053b04cb73292f22ba3657167532` | `d6cbae4a59e560d24156663dfaf4c8df020b8b05c6ca73af42ca2882992caa81` |
