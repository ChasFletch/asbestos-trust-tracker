"""Build the small SSR/client index and validate the downloadable provenance ledger."""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "data/provenance/trust_figures.csv"
INDEX = ROOT / "client/src/data/trustLedgerIndex.json"
LIVE_FIELDS = {"netAssets", "initialFunding", "cumulativePaid", "paymentPercentage", "paymentPercentageFB"}

def records(path):
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))

def validate_sources(rows):
    manifest = records(ROOT / "evidence/manifest.csv")
    paths = {}
    for entry in manifest:
        path = ROOT / entry["path"]
        assert path.resolve().is_relative_to(ROOT / "evidence")
        assert entry["path"] not in paths
        paths[entry["path"]] = entry
        content = path.read_bytes()
        assert hashlib.sha256(content).hexdigest() == entry["sha256"], path
        assert datetime.fromisoformat(entry["fetched_at"].replace("Z", "+00:00")).utcoffset().total_seconds() == 0
        if path.suffix == ".pdf":
            assert content.startswith(b"%PDF-") and entry["original_sha256"] == entry["sha256"], path
        if path.suffix == ".docx":
            assert content.startswith(b"PK") and "word/document.xml" in ZipFile(path).namelist(), path
    for row in rows:
        assert len(row["last_changed_commit"]) == 40
        date.fromisoformat(row["last_changed_date"])
        status = row["status"]
        assert status in {"VERIFIED", "MISMATCH", "STALE", "UNSOURCED", "ACCESS_FAILED"}
        if status in {"VERIFIED", "MISMATCH", "STALE"}:
            assert row["source_value"] and row["evidence_path"] and row["source_url"]
        if status in {"MISMATCH", "STALE"}:
            assert row["as_of_date"]
        if row["evidence_path"]:
            assert paths[row["evidence_path"]]["source_url"] == row["source_url"]
        if status == "ACCESS_FAILED":
            assert "access-evidence" in row["evidence_path"] and not row["source_value"]
        if row["timeline"] == "yes":
            assert status in {"VERIFIED", "STALE"} and row["as_of_date"]
    on_disk = {str(p.relative_to(ROOT)) for p in (ROOT / "evidence").rglob("*") if p.is_file()}
    assert on_disk == set(paths) | {"evidence/manifest.csv"}, "Manifest and evidence tree differ"
    keys = [(r["trust_name"], r["repo_path"], r["field"]) for r in rows]
    assert len(keys) == len(set(keys)), "Duplicate row identity"
    return paths

def render(rows):
    canonical = [r for r in rows if r["repo_path"] == "client/src/data/trust-figures.json"]
    roster = {r["trust_name"] for r in canonical if r["field"] == "record.status"}
    pinned = json.loads((ROOT / "client/src/data/trust-figures.json").read_text())
    assert roster == {trust["name"] for trust in pinned["trusts"]}
    lookup = {(row["trust_name"], row["field"]): row for row in canonical}
    for trust in pinned["trusts"]:
        for field in LIVE_FIELDS:
            if trust.get(field) is not None:
                assert lookup[trust["name"], field]["value_as_in_repo"] == str(trust[field])
        for account in trust.get("subAccounts", []):
            if account.get("value") is not None:
                field = "subAccounts." + account["name"] + ".value"
                assert lookup[trust["name"], field]["value_as_in_repo"] == str(account["value"])
    balances = [r for r in canonical if r["field"] == "netAssets"]
    floor = next(r for r in canonical if r["trust_name"] == "Tracker aggregate" and r["field"] == "remainingAssetsPoint")
    assert sum(int(r["value_as_in_repo"]) for r in balances) == int(floor["value_as_in_repo"])
    history = defaultdict(dict)
    for r in rows:
        if r["timeline"] != "yes":
            continue
        event = dict(date=r["as_of_date"], percentage=r["source_value"], scope=r["scope"], url=r["source_url"])
        identity = (event["date"], event["percentage"], event["url"], event["scope"])
        history[r["trust_name"]][identity] = event
    changes = [r["last_changed_date"] for r in canonical if r["field"] in LIVE_FIELDS or r["field"].startswith("subAccounts.") and r["field"].endswith(".value")]
    return {
        "coverage": len(roster),
        "floor": floor["value_as_in_repo"],
        "floorAsOf": floor["repo_as_of_date"],
        "floorSource": "https://github.com/ChasFletch/asbestos-trust-tracker/blob/" + floor["last_changed_commit"] + "/" + floor["repo_path"],
        "balanceCount": sum(int(r["value_as_in_repo"]) > 0 for r in balances),
        "modified": max(changes),
        "history": {name: [events[key] for key in sorted(events)] for name, events in sorted(history.items())},
    }

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rows = records(CSV)
    validate_sources(rows)
    assert (ROOT / "client/public/data/trust_figures.csv").read_bytes() == CSV.read_bytes()
    result = json.dumps(render(rows), ensure_ascii=False, indent=2) + "\n"
    if args.check:
        assert INDEX.read_text() == result, "Run scripts/generate-trust-ledger.py to refresh the index"
    else:
        INDEX.write_text(result)
