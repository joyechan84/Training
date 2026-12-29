#!/usr/bin/env python3
"""원/달러 환율과 국제 사료곡물 가격을 모아 예상 사료비 지표를 만든다.

출처
- 원/달러 환율(일별): 유럽중앙은행(ECB) 기준환율 via Frankfurter API(api.frankfurter.dev),
  실패 시 미국 연방준비제도(FRB) H.10 via FRED(DEXKOUS)
- 국제 곡물가(월별, 달러/톤): IMF 1차산품 가격 via FRED
  옥수수 PMAIZMTUSDM, 대두박 PSMEAUSDM, 소맥 PWHEAMTUSDM

출력: livestock/data/market.json (표준 라이브러리만 사용)
"""
from __future__ import annotations

import csv
import io
import json
import sys
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "market.json"
KST = timezone(timedelta(hours=9))
UA = "Mozilla/5.0 (compatible; LivestockMarketBot/1.0)"

# 배합사료 원료 중 수입 곡물 구성 비율(가정). 옥수수·대두박·소맥이 주원료.
GRAINS = {
    "corn": {"name": "옥수수", "fred": "PMAIZMTUSDM", "weight": 0.55},
    "soymeal": {"name": "대두박", "fred": "PSMEAUSDM", "weight": 0.25},
    "wheat": {"name": "소맥(밀)", "fred": "PWHEAMTUSDM", "weight": 0.20},
}
# 배합사료 가격에서 수입 원료비가 차지하는 비중(가정)
RAW_SHARE = 0.65
# 원료 구매부터 사료 가격 반영까지 걸리는 시차(개월, 가정)
LAG_MONTHS = 3


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read()


def fred_series(series_id: str, start: date) -> list[tuple[str, float]]:
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}&cosd={start.isoformat()}"
    rows = []
    for row in csv.reader(io.StringIO(get(url).decode("utf-8"))):
        if len(row) < 2 or row[0] in ("DATE", "observation_date"):
            continue
        try:
            rows.append((row[0], float(row[1])))
        except ValueError:  # 결측치 "."
            continue
    return rows


def fx_daily(start: date) -> tuple[list[tuple[str, float]], str]:
    try:
        data = json.loads(get(f"https://api.frankfurter.dev/v1/{start.isoformat()}..?from=USD&to=KRW"))
        rows = sorted((d, v["KRW"]) for d, v in data["rates"].items())
        if rows:
            return rows, "유럽중앙은행(ECB) 기준환율"
    except Exception as e:
        print(f"[warn] Frankfurter 실패: {e}", file=sys.stderr)
    return fred_series("DEXKOUS", start), "미국 연준(FRB) H.10 환율"


def monthly_avg(rows: list[tuple[str, float]]) -> dict[str, float]:
    acc: dict[str, list[float]] = {}
    for d, v in rows:
        acc.setdefault(d[:7], []).append(v)
    return {m: sum(vs) / len(vs) for m, vs in acc.items()}


def main() -> int:
    today = datetime.now(KST).date()
    fx, fx_source = fx_daily(today - timedelta(days=800))
    if not fx:
        print("환율 데이터를 받지 못했습니다.", file=sys.stderr)
        return 1
    fx_m = monthly_avg(fx)

    grains = {}
    for key, g in GRAINS.items():
        try:
            series = fred_series(g["fred"], today - timedelta(days=900))
            grains[key] = {m[:7]: v for m, v in series}
            print(f"[ok]   {g['name']}: {len(series)}개월")
        except Exception as e:
            print(f"[fail] {g['name']}: {e}", file=sys.stderr)
    if len(grains) < len(GRAINS):
        print("곡물가 일부를 받지 못했습니다.", file=sys.stderr)
        return 1

    # 원화 기준 수입 원료 단가 지수(원/톤) = Σ 비중 × 달러가격 × 월평균 환율
    months = sorted(set(fx_m) & set.intersection(*(set(v) for v in grains.values())))
    cost = []
    for m in months:
        usd = sum(GRAINS[k]["weight"] * grains[k][m] for k in GRAINS)
        cost.append({"month": m, "usd_per_ton": round(usd, 1), "fx": round(fx_m[m], 2),
                     "krw_per_ton": round(usd * fx_m[m])})

    est = None
    if len(cost) > LAG_MONTHS:
        now, before = cost[-1], cost[-1 - LAG_MONTHS]
        change = now["krw_per_ton"] / before["krw_per_ton"] - 1
        usd_change = now["usd_per_ton"] / before["usd_per_ton"] - 1
        fx_change = now["fx"] / before["fx"] - 1
        est = {
            "basis_month": now["month"],
            "compare_month": before["month"],
            "import_cost_change": round(change, 4),
            "grain_usd_change": round(usd_change, 4),
            "fx_change": round(fx_change, 4),
            "feed_price_change": round(RAW_SHARE * change, 4),
        }

    last = fx[-1]
    OUT.write_text(json.dumps({
        "updated": datetime.now(KST).isoformat(),
        "assumptions": {
            "raw_share": RAW_SHARE,
            "lag_months": LAG_MONTHS,
            "weights": {k: g["weight"] for k, g in GRAINS.items()},
        },
        "fx": {
            "source": fx_source,
            "latest": {"date": last[0], "rate": round(last[1], 2)},
            "daily": [[d, round(v, 2)] for d, v in fx[-260:]],
            "monthly": {m: round(v, 2) for m, v in sorted(fx_m.items())[-24:]},
        },
        "grains": {
            "source": "IMF 1차산품 가격(Primary Commodity Prices), FRED 제공",
            "unit": "달러/톤",
            "series": {k: {"name": GRAINS[k]["name"],
                           "monthly": {m: round(v, 1) for m, v in sorted(grains[k].items())[-24:]}}
                       for k in GRAINS},
        },
        "import_cost": cost[-24:],
        "estimate": est,
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"saved -> {OUT} (환율 {last[0]} {last[1]:.2f}원)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
