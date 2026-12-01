"""Build a focused backend follow-up from the actual published contract and evidence."""
import hashlib
import json
from copy import deepcopy
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
current_contract = ROOT / "Docs/openapi-v1.3.json"
if current_contract.exists():
    current = json.loads(current_contract.read_text())
    schemas = current["components"]["schemas"]
    if current["info"].get("version") == "1.3.0" and all(
        not schemas[name].get("nullable", False)
        for name in ("ClientInvoiceSummary", "ClientInvoiceDraft")
    ):
        print("Follow-up schema/branding fixes are published in Golden Leaf API 1.3.0. Historical ZIP retained unchanged; see Docs/backend-followup-verification-2026-12-01.md for authenticated acceptance limits.")
        raise SystemExit(0)
FILES = [
    "Docs/golden-leaf-backend-followup-prompt.txt",
    "Docs/backend-integration-status-2026-12-01.md",
    "Docs/backend-api-verification-2026-12-01.json",
    "Docs/openapi-published-2026-12-01.json",
    "Docs/invoicing-v1.md",
    "Docs/employee-access-v3.md",
    "Docs/permission-catalog-v3.json",
    "Docs/permission-baselines-v3.json",
]
entries = {name: (ROOT / name).read_bytes() for name in FILES}
for source in ("src/lib/api/invoiceContract.ts", "src/lib/invoices.ts"):
    entries[f"frontend-reference/{Path(source).name}"] = (ROOT / source).read_bytes()
spec = json.loads(entries["Docs/openapi-published-2026-12-01.json"])
report = json.loads(entries["Docs/backend-api-verification-2026-12-01.json"])
assert not report["authenticatedFlowTested"] and not report["operationalWrites"]
assert report["summary"]["failed"] == 0
assert hashlib.sha256(entries["Docs/openapi-published-2026-12-01.json"]).hexdigest() == report["publishedContractSha256"], "Capture the published contract and rerun verification before packaging."

patch = [
    {"op": "replace", "path": "/info/title", "value": "Golden Leaf Backend API"},
    {"op": "replace", "path": "/info/description", "value": "REST API for Golden Leaf (Cloudflare Workers + Hono + D1 + Drizzle + Cloudinary), including employee access v3 and stock pricing/client invoicing."},
]
for schema, slot in (("ClientInvoiceSummary", "current"), ("ClientInvoiceDraft", "draft")):
    assert spec["components"]["schemas"][schema].get("nullable") is True
    patch.append({"op": "remove", "path": f"/components/schemas/{schema}/nullable"})
    # Inline a nullable copy at the optional slot. This avoids OpenAPI 3.0
    # validators applying a non-null referenced object inside nullable allOf.
    nullable_slot = deepcopy(spec["components"]["schemas"][schema])
    nullable_slot["nullable"] = True
    patch.append({"op": "replace", "path": f"/components/schemas/BookingClientInvoices/properties/{slot}",
                  "value": nullable_slot})
entries["suggested-openapi-cleanup.patch.json"] = (json.dumps(patch, indent=2) + "\n").encode()
entries["START_HERE.md"] = b"""# Golden Leaf backend follow-up - 1 December 2026

Copy Docs/golden-leaf-backend-followup-prompt.txt to the developer and attach this ZIP.
Read Docs/backend-integration-status-2026-12-01.md for the current status.

Already published: all required stock pricing/invoice operations, v3 flags/catalog
and personal payroll history. The frontend is wired to the captured published API.
Do not rebuild these endpoints solely because authenticated acceptance is pending.

Confirmed corrections: API branding/release metadata; restrict invoice summary
and draft nullability to the optional current/draft slots. The illustrative JSON
Patch is not a backend source patch and does not choose a release version.

Remaining verification: actual session activation, role enforcement, price save
persistence, revisions, invoice snapshots/numbering/idempotency/payments, financial
privacy, and manager approvals. These are unverified, not established failures.

The dated report contains public contract, signed-out GET and OPTIONS evidence only.
No login or operational write was performed. Use dedicated authenticated backend
test accounts/fixtures for acceptance. Never force frontend flags or fake saves.

The stock-price rule includes owners, managers AND permanent workers. The separate
price-only PATCH works without stock.edit. Extra-charge rates remain owner-only;
invoice preparation/sharing remains owner/manager-only.

Original full handoff and historical ZIPs are preserved separately. This follow-up
contains the actual published snapshot, not the old proposed contract as a target.
frontend-reference/ files illustrate validation only; they are not backend source.
MANIFEST.json gives SHA-256 hashes for every other entry. No credentials included.
"""
manifest = {
    "package": "Golden Leaf backend follow-up", "requirementsDate": "2026-12-01",
    "status": "Published frontend integration; confirmed schema cleanup and authenticated acceptance pending",
    "publishedContractSha256": report["publishedContractSha256"],
    "files": {name: hashlib.sha256(body).hexdigest() for name, body in sorted(entries.items())},
}
entries["MANIFEST.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
out = ROOT / "output/golden-leaf-backend-followup-2026-12-01.zip"
out.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(out, "w", ZIP_DEFLATED) as archive:
    for name, body in sorted(entries.items()):
        archive.writestr(name, body)
with ZipFile(out) as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == len(set(archive.namelist()))
    for name, digest in manifest["files"].items():
        assert hashlib.sha256(archive.read(name)).hexdigest() == digest
print(f"Built {out.name}: {len(entries)} entries, CRC/SHA-256 verified.")
