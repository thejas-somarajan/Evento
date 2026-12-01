"""Package the current Golden Leaf backend contract, prompt and examples (no secrets)."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")
if not NODE:
    raise SystemExit("Node 26 is required to regenerate the backend contracts.")
for builder in ("build-access-v3-handoff.mjs", "build-invoicing-handoff.mjs"):
    subprocess.run([NODE, str(ROOT / "scripts" / builder)], cwd=ROOT, check=True)

FILES = [
    "Docs/golden-leaf-backend-prompt.txt",
    "Docs/invoicing-v1.md",
    "Docs/employee-access-v3.md",
    "Docs/permission-catalog-v3.json",
    "Docs/permission-baselines-v3.json",
    "Docs/openapi-invoicing-v1.proposed.json",
    "Docs/openapi-employee-access-v3.proposed.json",
    "Docs/openapi-v1.2.json",
    "Docs/employee-access-v1.md",
    "Docs/employee-access-v2.md",
    "Docs/salary-advances-v1.md",
]
entries = {name: (ROOT / name).read_bytes() for name in FILES}
for name in ("invoices.ts", "invoicePdf.ts", "api/invoiceContract.ts"):
    entries[f"frontend-reference/{name}"] = (ROOT / "src/lib" / name).read_bytes()

entries["START_HERE.md"] = b"""# Golden Leaf backend developer handoff

This is an implementation handoff, not backend source or a deployed release.
Copy Docs/golden-leaf-backend-prompt.txt into your developer/agent task and attach this ZIP.

Read in order:
1. Docs/golden-leaf-backend-prompt.txt - current scope and latest business rules.
2. Docs/invoicing-v1.md - exact pricing/invoice behavior, authorization and acceptance.
3. Docs/employee-access-v3.md - worker policy, private finances and migration.
4. Docs/openapi-invoicing-v1.proposed.json - combined proposed API (includes v3).
5. Docs/permission-catalog-v3.json and permission-baselines-v3.json - exact policy.

Latest stock rule: owners, managers AND permanent workers can add/edit/clear stock
per-piece client prices. Price-only editing must work without stock.edit.
Temporary workers cannot access stock prices. Additional-charge rates remain
owner-controlled; invoices and sharing remain owner/manager-only.

The UI is intentionally hidden until authenticated invoicingV1=true. Implement
and verify storage, permissions and endpoints before enabling it. Do not bypass
the gate or simulate successful saves locally. The frontend renders real PDFs
from authenticated canonical JSON exports; no backend PDF service is needed.

The combined proposed OpenAPI and latest prompt take precedence over historical
v1/v2 requirements. Published openapi-v1.2.json is baseline context, not evidence
of deployed pricing/v3 support. Reconcile the proposal with the real backend.

examples/ contains fictitious contract payloads, never live customer data.
frontend-reference/ contains non-standalone integration/layout references; it is
not backend code to copy unchanged. All backend calculations remain authoritative.
MANIFEST.json records SHA-256 hashes for every other archive entry.

Rebuild from the frontend checkout: python3 scripts/build-backend-handoff.py
Historical employee-access-v2 and salary ZIPs are not updated or overwritten.
"""

def example(name, value):
    entries[f"examples/{name}.json"] = (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()

example("stock-price-unpriced-response", {"data": {"stockItemId": "chairs", "unitPricePaise": None, "revision": "price-1"}})
example("stock-price-update-request", {"unitPricePaise": 7529, "revision": "price-1"})
example("stock-price-update-response", {"data": {"stockItemId": "chairs", "unitPricePaise": 7529, "revision": "price-2"}})
example("invoice-draft-request", {"bookingId": "b", "revision": None, "replacesInvoiceId": None, "additionalCharges": [{"priceTypeId": "labour", "quantity": 1}]})
example("invoice-issue-request", {"bookingId": "b", "revision": "preview-1"})
export = subprocess.run(
    [NODE, "--input-type=module", "-e", "import { invoiceFixture } from './tests/fixtures/invoice.ts'; console.log(JSON.stringify({data:invoiceFixture}));"],
    cwd=ROOT, check=True, capture_output=True, text=True,
)
example("invoice-export-response", json.loads(export.stdout))
example("feature-flags-fragment", {"features": {"employeeAccessV3": True, "invoicingV1": True}, "note": "Fragment only, not a complete Session. Enable only after authenticated backend acceptance. Existing independent feature flags remain unchanged."})

spec = json.loads(entries["Docs/openapi-invoicing-v1.proposed.json"])
def validate_refs(value):
    if isinstance(value, dict):
        if "$ref" in value and value["$ref"].startswith("#/"):
            target = spec
            for part in value["$ref"][2:].split("/"):
                target = target[part.replace("~1", "/").replace("~0", "~")]
        for child in value.values():
            validate_refs(child)
    elif isinstance(value, list):
        for child in value:
            validate_refs(child)
validate_refs(spec)
assert spec["paths"]["/pricing/stock-items/{itemId}"]["patch"]["x-golden-leaf-roles"] == ["owner", "manager", "worker:permanent"]

manifest = {
    "package": "Golden Leaf backend handoff",
    "requirementsDate": "2026-11-30",
    "status": "Proposed backend implementation; frontend prepared; deployment/authenticated acceptance pending",
    "combinedContract": "Docs/openapi-invoicing-v1.proposed.json",
    "files": {name: hashlib.sha256(body).hexdigest() for name, body in sorted(entries.items())},
}
entries["MANIFEST.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
out = ROOT / "output/golden-leaf-backend-handoff.zip"
out.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(out, "w", ZIP_DEFLATED) as archive:
    for name, body in sorted(entries.items()):
        archive.writestr(name, body)
with ZipFile(out) as archive:
    assert archive.testzip() is None
    for name, digest in manifest["files"].items():
        assert hashlib.sha256(archive.read(name)).hexdigest() == digest
print(f"Built {out.name}: {len(entries)} entries; CRC, SHA-256 and OpenAPI references verified.")
