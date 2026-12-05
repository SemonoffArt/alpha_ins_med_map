import json
import openpyxl

path = "Клиники по программе.xlsx"
wb = openpyxl.load_workbook(path, data_only=True)
out = {"sheets": wb.sheetnames, "data": {}}
for ws in wb.worksheets:
    rows = []
    for row in ws.iter_rows(values_only=True):
        rows.append(["" if c is None else str(c) for c in row])
    out["data"][ws.title] = rows

with open("dump.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print("rows written", {k: len(v) for k, v in out["data"].items()})
