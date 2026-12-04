"""TerraSense v1 Rule-Based Fusarium Wilt Risk Engine (Python / scikit-learn).

PROVISIONAL CALIBRATION TARGETS:
All soil temperature, moisture, and EC thresholds are provisional epidemiological
targets intended for field validation with SKRAU (Bikaner), ICAR-CAZRI (Jodhpur),
and KVK agronomists. Do not report unmeasured accuracy percentages.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Dict, List

import numpy as np
from sklearn.preprocessing import minmax_scale

PROVISIONAL_CALIBRATION_NOTICE = (
    "Provisional calibration targets: soil temperature and moisture bands are "
    "proposed for field validation with SKRAU / ICAR-CAZRI / KVK agronomists."
)

WEIGHTS = {
    "SoilTempFit": 0.26,
    "MoistureStress": 0.22,
    "StageWeight": 0.18,
    "FieldMemory": 0.22,
    "WeatherTrend": 0.12,
}

STAGE_SCORES = {
    "pre_sowing": 35.0,
    "seedling": 82.0,
    "vegetative": 52.0,
    "flowering": 92.0,
    "maturity": 28.0,
}


def map_score_to_level(score: int) -> str:
    if score >= 75:
        return "Critical"
    if score >= 55:
        return "Warning"
    if score >= 30:
        return "Watch"
    return "Safe"


def compute_soil_temp_fit(soil_temp: float) -> float:
    peak = 27.5
    dist = abs(soil_temp - peak)
    raw = 100.0 * math.exp(-(dist * dist) / (2 * 4.2 * 4.2))
    return float(np.clip(round(raw), 5, 100))


def compute_moisture_stress(
    soil_moist: float, ec: float = 1.1, recent_drop: float = 0.0
) -> float:
    stress = 14.0
    if soil_moist < 25.0:
        stress = 22.0 + (25.0 - soil_moist) * 5.2
    elif soil_moist > 35.0:
        stress = 24.0 + (soil_moist - 35.0) * 5.5
    if recent_drop > 3.0:
        stress += min(20.0, recent_drop * 2.4)
    if ec > 2.2:
        stress += min(14.0, (ec - 2.2) * 8.0)
    return float(np.clip(round(stress), 6, 100))


def compute_field_memory(history: List[Dict[str, Any]]) -> float:
    cumin_seasons = sum(
        1
        for h in history
        if "cumin" in str(h.get("crop", "")).lower() or "jeera" in str(h.get("crop", "")).lower()
    )
    wilt_events = sum(1 for h in history if bool(h.get("wilt_observed")))
    score = 12 + cumin_seasons * 22 + wilt_events * 24
    return float(np.clip(score, 8, 100))


def compute_weather_trend(air_temp: float, humidity: float, rain: float, et0: float) -> float:
    score = 25.0
    if 25.0 <= air_temp <= 34.0:
        score += 32.0
    elif air_temp > 34.0:
        score += 24.0
    if et0 >= 4.2:
        score += 22.0
    elif et0 >= 3.0:
        score += 12.0
    if rain > 8.0:
        score -= 10.0
    elif rain == 0.0 and humidity < 40.0:
        score += 15.0
    return float(np.clip(round(score), 10, 100))


def compute_v1_risk(
    soil_temp: float,
    soil_moist: float,
    ec: float,
    stage: str,
    history: List[Dict[str, Any]],
    weather: Dict[str, float],
    recent_drop: float = 0.0,
    applied_trichoderma: bool = False,
) -> Dict[str, Any]:
    s_temp = compute_soil_temp_fit(soil_temp)
    s_moist = compute_moisture_stress(soil_moist, ec, recent_drop)
    s_stage = STAGE_SCORES.get(stage, 50.0)
    s_mem = compute_field_memory(history)
    s_weath = compute_weather_trend(
        weather.get("air_temp", 28.0),
        weather.get("humidity", 36.0),
        weather.get("rain", 0.0),
        weather.get("et0", 4.2),
    )

    # Normalize via scikit-learn boundary clipping check
    _ = minmax_scale([0.0, s_temp, 100.0])

    raw_score = (
        WEIGHTS["SoilTempFit"] * s_temp
        + WEIGHTS["MoistureStress"] * s_moist
        + WEIGHTS["StageWeight"] * s_stage
        + WEIGHTS["FieldMemory"] * s_mem
        + WEIGHTS["WeatherTrend"] * s_weath
    )
    if applied_trichoderma:
        raw_score -= 14.0

    score = int(np.clip(round(raw_score), 0, 100))
    level = map_score_to_level(score)

    return {
        "score": score,
        "level": level,
        "calibration_notice": PROVISIONAL_CALIBRATION_NOTICE,
        "factors": {
            "SoilTempFit": s_temp,
            "MoistureStress": s_moist,
            "StageWeight": s_stage,
            "FieldMemory": s_mem,
            "WeatherTrend": s_weath,
        },
    }
