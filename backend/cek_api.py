import json
import sys
from pathlib import Path

import requests

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
root = Path("contoh")
expected = json.loads((root / "expected_m4" / "expected.json").read_text())

ok = True
for name, e in expected.items():
    with open(root / "input" / name, "rb") as f:
        r = requests.post(f"{BASE}/api/predict", files={"photo": (name, f, "image/jpeg")}, timeout=120)
    r.raise_for_status()
    j = r.json()
    d = abs(j["flood_percentage"] - e["flood_percent"])
    good = d <= 0.5 and j["is_low_light"] == e["is_dark"]
    ok &= good
    print(f"{name}: {j['flood_percentage']:.2f}% (harapan {e['flood_percent']:.2f}, selisih {d:.2f}) "
          f"gelap={j['is_low_light']} (harapan {e['is_dark']}) {'OK' if good else 'BEDA'}")
print("SEMUA OK" if ok else "ADA YANG BEDA")