# Trust figure ledger

The CSV inventories the tracker at commit `12bd99f7e562582f030ea598cd4b5d3f0dde4bf7`. The primary-source review took place on 2026-12-02 UTC. The audit date is independent of both the source’s applicability date and the date a figure changed in Git.

## Reading a row

A row identifies a trust, repository file, and field. Duplicate amounts may belong to different observations or code paths. The live JSON, legacy database seeds and fallbacks, stored payment notices, recovery proposals, editorial change records, historical audit snapshots, retained notices, and non-operating research records are distinguished by `repo_path` and `field`. A numbered mention identifies a literal in the named narrative field. A change record can discuss multiple trusts or an aggregate. Rows are an inventory, and summing the value column across rows would double-count. Rates use percentage points. Dollar figures retain the precision and qualifiers present in the source or repository.

- `value_as_in_repo`, `repo_as_of_date`, and `repo_path` preserve the repository side of the comparison. For change entries, the repository date can refer to the change entry itself.
- `last_changed_commit` and `last_changed_date` identify the last change to the field’s value on first-parent history. Reformatting and later citation edits do not move the date of a numeric field. A binary-document row uses the commit that last changed that document.
- `source_url` identifies the official trust publication, its designated administrator’s trust publication, or the free public copy of a filing. `source_type` identifies the channel. Both may be empty when there is no admissible source.
- `source_value`, `as_of_date`, and `scope` describe what the source supports. A month-only date retains its original precision. A dated notice can confirm how claims were being paid on that date without establishing the first effective date. Scope distinguishes payment cycles, subaccounts, interim rates, and transition exceptions.
- `evidence_path` joins to `evidence/manifest.csv`. The manifest hashes the file in the repository. For a redacted extract it also records the hash of the original response. Personal docket material, signatures selected for redaction, HTML scripts and challenge details are omitted. Access receipts contain minimal retrieval metadata.
- `timeline=yes` selects dated, source-supported observations for draft trust pages. An empty history means the ledger lacks an eligible dated entry. Figures without an applicability date stay available in the download.

## Status at the time of review

| Status | Meaning |
| --- | --- |
| VERIFIED | A retrieved permitted source supports the figure. When it omits the applicable date, the source-date cell stays empty. |
| STALE | The source supports the value, and even the latest possible day of its stated period is more than twelve months old. |
| MISMATCH | An admissible source shows a conflicting amount or effective date. The scope identifies differences in period, effective date, precision, or the financial measure being compared. Legacy seed conflicts refer to the seed field. |
| UNSOURCED | Evidence sufficient to verify this particular field, period, and scope is missing. A derived figure may have component evidence without an explicit single-source total. |
| ACCESS_FAILED | The relevant retrieval errored or was blocked. It supplies no evidence that a public figure changed. |

The tracker’s documented remaining-assets floor is an arithmetic sum of mixed-date balances that include secondary-source records. The generator checks that the CSV reproduces that total, while individual rows retain their primary-source verification status. The software package’s MIT metadata does not establish rights in the dataset or the underlying documents. Dataset licensing is undetermined.

## Regenerating and checking the draft

Run `python3 scripts/generate-trust-ledger.py` after editing the CSV, then `python3 scripts/generate-trust-ledger.py --check`. The generated index supplies the templates and server-rendered Dataset metadata. The public CSV path resolves to the ledger itself. The check covers row identities, the live JSON fields and subaccount values, exact aggregate arithmetic, the generated view, hashes, and evidence-file types.

Historical audit rows and archived texts can preserve figures whose original applicable dates or free primary copies could not be located. The draft does not claim independent primary coverage of every historical narrative in the repository.
