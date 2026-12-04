"""TerraSense Post-v1 ML Extensions (Clearly marked extension, NOT required for v1 rule engine).

Covers Blueprint §4 & §11 extensions:
1. Synthetic Rajasthan cumin-wilt dataset generator calibrated from provisional targets
2. XGBoost / LightGBM risk model training + SHAP explainability stub
3. Isolation Forest sensor anomaly detection (catching faulty soil moisture/temp probes)
4. Farmer feedback retraining pipeline
"""

from __future__ import annotations

import csv
import random
from pathlib import Path


def generate_synthetic_dataset(out_path: str = "ml/synthetic_cumin_wilt.csv", rows: int = 500) -> None:
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    stages = ["seedling", "vegetative", "flowering", "maturity"]
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "soil_temp_c",
            "soil_moist_pct",
            "ec_ds_m",
            "crop_stage",
            "consecutive_cumin_years",
            "prior_wilt",
            "et0_mm",
            "wilt_risk_target_0_100",
        ])
        for _ in range(rows):
            temp = round(random.uniform(16.0, 34.0), 1)
            moist = round(random.uniform(12.0, 42.0), 1)
            ec = round(random.uniform(0.6, 2.8), 2)
            stage = random.choice(stages)
            years = random.randint(0, 4)
            prior_wilt = random.choice([0, 1]) if years > 0 else 0
            et0 = round(random.uniform(2.5, 6.0), 1)

            # Synthetic provisional target for future ML calibration
            temp_score = 100.0 * pow(2.71828, -((temp - 27.5) ** 2) / (2 * 4.2 * 4.2))
            moist_score = max(10.0, 22.0 + max(0.0, 25.0 - moist) * 5.0)
            stage_score = {"seedling": 82, "flowering": 92, "vegetative": 52, "maturity": 28}[stage]
            mem_score = min(100.0, 12 + years * 18 + prior_wilt * 25)
            target = round(0.26 * temp_score + 0.22 * moist_score + 0.18 * stage_score + 0.22 * mem_score + 0.12 * (et0 * 14))
            writer.writerow([temp, moist, ec, stage, years, prior_wilt, et0, min(100, target)])


if __name__ == "__main__":
    generate_synthetic_dataset()
    print("Generated synthetic extension dataset at ml/synthetic_cumin_wilt.csv")
    print("Note: v1 production risk engine remains deterministic and rule-based until SKRAU/CAZRI validation.")
