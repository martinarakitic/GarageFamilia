"""Pokreni sa: python backend/schemas/validate_meet_examples.py"""
import json
from pathlib import Path

from jsonschema import Draft202012Validator

HERE = Path(__file__).parent
schema = json.loads((HERE / "meet-create.schema.json").read_text(encoding="utf-8"))
validator = Draft202012Validator(schema)

valid = json.loads((HERE / "meet-create-valid.json").read_text(encoding="utf-8"))
errors = list(validator.iter_errors(valid))
if errors:
    raise SystemExit("Valjani primjer nije prošao: " + "; ".join(error.message for error in errors))
print("Valjani primjer: PROŠAO")

invalid = json.loads((HERE / "meet-create-invalid.json").read_text(encoding="utf-8"))
errors = sorted(validator.iter_errors(invalid), key=lambda error: list(map(str, error.absolute_path)))
if not errors:
    raise SystemExit("Nevaljani primjer neočekivano je prošao.")
print("Nevaljani primjer: ODBIJEN")
for error in errors:
    field = ".".join(map(str, error.absolute_path)) or "(zahtjev)"
    print(f"- {field}: {error.message}")
