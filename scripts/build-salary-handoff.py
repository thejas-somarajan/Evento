"""Build the proposed additive API contract and a reviewable backend handoff ZIP."""
import json
from copy import deepcopy
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
spec = json.loads((root / "Docs/openapi-v1.2.json").read_text())
if "/me/salary-advances" in spec["paths"]:
    print("Salary APIs are now published. Historical proposal/ZIP retained unchanged; use Docs/openapi-v1.2.json and scripts/check-salary-api.mjs for the current integration.")
    raise SystemExit(0)
base_operation_count = sum(method in {"get", "post", "put", "patch", "delete", "head", "options"} for path in spec["paths"].values() for method in path)
spec["info"]["title"] += " — PROPOSED salary advances extension"
spec["info"]["version"] += "+salary-advances-proposal"
spec["info"]["description"] = "PROPOSAL ONLY. Not deployed. See salary-advances-v1.md for invariants, authorization, deadline assumptions and acceptance tests."
schemas = spec["components"]["schemas"]
ref = lambda name: {"$ref": f"#/components/schemas/{name}"}
string = {"type": "string"}
money = {"type": "integer", "minimum": 0, "maximum": 9007199254740991}
month = {"type": "string", "pattern": r"^\d{4}-(0[1-9]|1[0-2])$"}
date = {"type": "string", "format": "date"}
revision = {"type": "string", "minLength": 1}
states = ["pending", "approved", "paid", "rejected", "cancelled"]


def obj(properties, required=None):
    return {"type": "object", "properties": properties, "required": list(properties) if required is None else required, "additionalProperties": False}


schemas["SalaryAdvance"] = obj({
    "id": string, "revision": revision, "userId": string, "workerName": string,
    "payrollMonth": month, "amountPaise": {**money, "minimum": 1},
    "reason": {"type": "string", "minLength": 1, "maxLength": 1000},
    "status": {"type": "string", "enum": states},
    "createdAt": {"type": "string", "format": "date-time"},
    "decisionNote": {"type": "string", "nullable": True},
    "paidAt": {"type": "string", "format": "date-time", "nullable": True},
    "ledgerEntryId": {"type": "string", "nullable": True},
    "capabilities": obj({k: {"type": "boolean"} for k in ["canApprove", "canReject", "canPay", "canCancel"]}),
})
schemas["MyPayroll"] = obj({"summary": ref("PermanentPay"), "dueDate": date, "reminderDate": date, "canRequestAdvance": {"type": "boolean"}})
schemas["SalaryAdvanceInput"] = obj({"payrollMonth": month, "amountPaise": {**money, "minimum": 1}, "reason": {"type": "string", "minLength": 1, "maxLength": 1000}})
schemas["SalaryAdvanceCancellationInput"] = obj({"revision": revision})
schemas["SalaryAdvanceDecisionInput"] = {"oneOf": [
    obj({"revision": revision, "action": {"type": "string", "enum": ["approve"]}, "note": {"type": "string", "minLength": 1, "maxLength": 1000}}, ["revision", "action"]),
    obj({"revision": revision, "action": {"type": "string", "enum": ["reject"]}, "note": {"type": "string", "minLength": 1, "maxLength": 1000}}),
]}
schemas["SalaryAdvancePaymentInput"] = obj({"revision": revision, "entryDate": {**date, "description": "Actual non-future IST date of money handover; does not change payrollMonth."}, "paymentMethod": {"type": "string", "enum": ["cash", "bank_transfer"]}, "reference": {"type": "string", "minLength": 1, "maxLength": 200}}, ["revision", "entryDate", "paymentMethod"])
schemas["Session"]["properties"]["features"] = {"type": "object", "properties": {"salaryAdvancesV1": {"type": "boolean", "description": "Advertise true only after complete backend implementation and acceptance."}}}
schemas["AlertView"]["properties"]["kind"]["enum"] += ["pending_salary_advances", "approved_salary_advances", "salary_due"]
target = schemas["AlertView"]["properties"]["target"]["properties"]
target["type"]["enum"] += ["salary_advances", "payroll"]
target["month"] = month


def response(schema, description):
    return {"description": description, "content": {"application/json": {"schema": schema}}}


def operation(name, summary, schema_name, *, body=None, params=None, paginated=False, created=False):
    data = {"type": "array", "items": ref(schema_name)} if paginated else ref(schema_name)
    envelope = obj({"data": data, **({"nextCursor": {"type": "string", "nullable": True}} if paginated else {})})
    result = {"operationId": name, "tags": ["Salary advances"], "summary": summary, "parameters": deepcopy(params or []), "responses": {"201" if created else "200": response(envelope, "Persisted result; private, no-store.")}}
    for status, desc in [("401", "No active authenticated session"), ("403", "Role, ownership or effective permission denied"), ("404", "Scoped resource not found"), ("409", "Revision, state, balance or idempotency conflict"), ("422", "Invalid fields")]:
        result["responses"][status] = response(ref("ErrorResponse"), desc)
    if body:
        result["parameters"].append({"in": "header", "name": "Idempotency-Key", "required": True, "schema": {"type": "string", "minLength": 1}})
        result["requestBody"] = {"required": True, "content": {"application/json": {"schema": ref(body)}}}
    return result


list_params = [
    {"in": "query", "name": "status", "schema": {"type": "string", "enum": [*states, "outstanding"]}},
    {"in": "query", "name": "cursor", "schema": {"type": "string", "minLength": 1}},
    {"in": "query", "name": "limit", "schema": {"type": "integer", "minimum": 1, "maximum": 100, "default": 25}},
]
id_param = [{"in": "path", "name": "advanceId", "required": True, "schema": {"type": "string", "minLength": 1}}]
spec["paths"]["/me/payroll"] = {"get": operation("getMyPayroll", "Active permanent worker's own monthly salary and balance", "MyPayroll", params=[{"in": "query", "name": "month", "required": True, "schema": month}])}
spec["paths"]["/me/salary-advances"] = {
    "get": operation("listMySalaryAdvances", "Active permanent worker's own salary advance history", "SalaryAdvance", paginated=True, params=list_params),
    "post": operation("requestSalaryAdvance", "Active permanent worker requests salary advance without a booking", "SalaryAdvance", body="SalaryAdvanceInput", created=True),
}
spec["paths"]["/me/salary-advances/{advanceId}/cancellation"] = {"post": operation("cancelMySalaryAdvance", "Cancel own pending unpaid request", "SalaryAdvance", body="SalaryAdvanceCancellationInput", params=id_param)}
spec["paths"]["/salary-advances"] = {"get": operation("listSalaryAdvances", "Owner / permitted manager review scoped requests across all months", "SalaryAdvance", paginated=True, params=list_params)}
spec["paths"]["/salary-advances/{advanceId}/decision"] = {"post": operation("decideSalaryAdvance", "Approve or reject without posting payment or reducing salary", "SalaryAdvance", body="SalaryAdvanceDecisionInput", params=id_param)}
spec["paths"]["/salary-advances/{advanceId}/payment"] = {"post": operation("paySalaryAdvance", "Atomically record actual handover, unique ledger expense and paid status", "SalaryAdvance", body="SalaryAdvancePaymentInput", params=id_param)}

# Validate every local schema reference and ensure exactly seven additive operations.
def validate_refs(value):
    if isinstance(value, dict):
        if "$ref" in value and value["$ref"].startswith("#/components/schemas/"):
            assert value["$ref"].split("/")[-1] in schemas, value["$ref"]
        for item in value.values(): validate_refs(item)
    elif isinstance(value, list):
        for item in value: validate_refs(item)


validate_refs(spec)
operation_count = sum(method in {"get", "post", "put", "patch", "delete", "head", "options"} for path in spec["paths"].values() for method in path)
assert operation_count == base_operation_count + 7
for path in spec["paths"].values():
    for operation in path.values():
        if isinstance(operation, dict) and "parameters" in operation:
            keys = [(p.get("in"), p.get("name")) for p in operation["parameters"] if "$ref" not in p]
            assert len(keys) == len(set(keys)), "Duplicate operation parameters"
proposal = root / "Docs/salary-advances-openapi-proposal.json"
proposal.write_text(json.dumps(spec, indent=2) + "\n")
files = [
    "Docs/salary-advances-v1.md", "Docs/salary-advances-openapi-proposal.json",
    "Docs/salary-advances-backend-prompt.txt", "src/lib/salary.ts", "src/lib/alerts.ts",
    "src/lib/api/types.ts", "src/lib/permissions.ts", "src/components/live/salary.tsx",
    "tests/salary.spec.ts", "scripts/build-salary-handoff.py",
]
output = root / "output/salary-advances-backend-handoff.zip"
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, "w", ZIP_DEFLATED) as archive:
    for file in files: archive.write(root / file, file)
with ZipFile(output) as archive:
    assert archive.testzip() is None
print(f"Generated proposal and verified handoff: {len(files)} files, {output.stat().st_size} bytes")
