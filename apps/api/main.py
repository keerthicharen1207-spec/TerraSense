"""TerraSense FastAPI Application Entrypoint matching Blueprint API contract."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from services.risk_engine import PROVISIONAL_CALIBRATION_NOTICE, compute_v1_risk

app = FastAPI(
    title="TerraSense API",
    description="Pre-symptom cumin wilt early-warning backend (FastAPI + scikit-learn + Open-Meteo)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SensorReadingIn(BaseModel):
    device_id: str
    soil_moist: float = Field(ge=0, le=100)
    soil_temp: float = Field(ge=-5, le=60)
    ec: float = Field(ge=0, le=20)
    battery: Optional[float] = 90.0
    ts: Optional[str] = None


class FarmIn(BaseModel):
    name: str
    user_id: str = "u-farmer-1"
    lat: float
    lng: float
    soil_type: str = "sandy_loam"
    area_ha: float = 2.0
    village: str
    district: str
    has_sensor: bool = False
    stage: str = "seedling"


class HistoryIn(BaseModel):
    season: str
    crop: str
    wilt_observed: bool = False


class SimulateIn(BaseModel):
    soil_moist: Optional[float] = None
    soil_temp: Optional[float] = None
    stage: Optional[str] = None
    irrigate_lightly: bool = False
    apply_trichoderma: bool = False


class AlertAckIn(BaseModel):
    alert_id: str
    action_type: Optional[str] = "trichoderma"


class FeedbackIn(BaseModel):
    farm_id: str
    disease_observed: bool
    photo_url: Optional[str] = None


class AdvisoryChatIn(BaseModel):
    farm_id: str
    question: str


class VisionTriageIn(BaseModel):
    farm_id: str
    notes: Optional[str] = None


# Minimal in-memory mirror for standalone FastAPI execution; production connects to Supabase Postgres/PostGIS
FARMS_DB: dict[str, dict] = {
    "farm-1": {
        "id": "farm-1",
        "name": "Ramdev Cumin Plot-A",
        "lat": 26.988,
        "lng": 73.405,
        "village": "Khinwsar",
        "district": "Nagaur",
        "soil_type": "sandy_loam",
        "has_sensor": True,
        "stage": "flowering",
        "device_id": "ESP32-RJ-101",
        "history": [
            {"season": "Rabi 2025-26", "crop": "Cumin", "wilt_observed": True},
            {"season": "Rabi 2024-25", "crop": "Cumin", "wilt_observed": False},
        ],
        "readings": [
            {"soil_moist": 17.4, "soil_temp": 28.2, "ec": 1.7, "battery": 88, "is_virtual_estimate": False}
        ],
    }
}
ALERTS_DB: list[dict] = []
FEEDBACK_DB: list[dict] = []


async def fetch_open_meteo(lat: float, lng: float) -> dict[str, float]:
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lng}"
        "&daily=temperature_2m_max,relative_humidity_2m_mean,precipitation_sum,et0_fao_evapotranspiration"
        "&timezone=Asia%2FKolkata&forecast_days=7"
    )
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            daily = resp.json()["daily"]
            return {
                "air_temp": float(daily["temperature_2m_max"][0]),
                "humidity": float(daily["relative_humidity_2m_mean"][0]),
                "rain": float(daily["precipitation_sum"][0]),
                "et0": float(daily["et0_fao_evapotranspiration"][0]),
            }
    except Exception:
        return {"air_temp": 30.2, "humidity": 32.0, "rain": 0.0, "et0": 4.7}


@app.post("/ingest/reading")
async def ingest_reading(payload: SensorReadingIn):
    target = next((f for f in FARMS_DB.values() if f.get("device_id") == payload.device_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Device not registered")
    entry = payload.model_dump()
    entry["ts"] = entry["ts"] or datetime.now(timezone.utc).isoformat()
    entry["is_virtual_estimate"] = False
    target["readings"].append(entry)
    weather = await fetch_open_meteo(target["lat"], target["lng"])
    risk = compute_v1_risk(
        payload.soil_temp, payload.soil_moist, payload.ec, target["stage"], target["history"], weather
    )
    return {"reading": entry, "risk": risk}


@app.post("/farms")
async def create_farm(payload: FarmIn):
    farm_id = f"farm-{len(FARMS_DB) + 1}"
    FARMS_DB[farm_id] = {
        **payload.model_dump(),
        "id": farm_id,
        "device_id": f"ESP32-RJ-{101 + len(FARMS_DB)}" if payload.has_sensor else f"VIRTUAL-{farm_id}",
        "history": [],
        "readings": [],
    }
    return FARMS_DB[farm_id]


@app.post("/farms/{farm_id}/history")
async def add_history(farm_id: str, payload: HistoryIn):
    if farm_id not in FARMS_DB:
        raise HTTPException(status_code=404, detail="Farm not found")
    FARMS_DB[farm_id]["history"].append(payload.model_dump())
    return {"status": "ok", "history": FARMS_DB[farm_id]["history"]}


@app.get("/farms/{farm_id}/readings")
async def get_readings(farm_id: str):
    if farm_id not in FARMS_DB:
        raise HTTPException(status_code=404, detail="Farm not found")
    return {"farm_id": farm_id, "readings": FARMS_DB[farm_id]["readings"]}


@app.get("/farms/{farm_id}/risk")
async def get_risk(farm_id: str):
    farm = FARMS_DB.get(farm_id)
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    weather = await fetch_open_meteo(farm["lat"], farm["lng"])
    latest = farm["readings"][-1] if farm["readings"] else {"soil_temp": weather["air_temp"] * 0.9, "soil_moist": 21.0, "ec": 1.2}
    return compute_v1_risk(latest["soil_temp"], latest["soil_moist"], latest["ec"], farm["stage"], farm["history"], weather)


@app.get("/farms/{farm_id}/forecast")
async def get_forecast(farm_id: str):
    risk = await get_risk(farm_id)
    return {"farm_id": farm_id, "calibration_notice": PROVISIONAL_CALIBRATION_NOTICE, "today": risk}


@app.post("/farms/{farm_id}/simulate")
async def simulate_farm(farm_id: str, payload: SimulateIn):
    farm = FARMS_DB.get(farm_id)
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    weather = await fetch_open_meteo(farm["lat"], farm["lng"])
    latest = farm["readings"][-1] if farm["readings"] else {"soil_temp": 27.5, "soil_moist": 19.0, "ec": 1.4}
    moist = payload.soil_moist if payload.soil_moist is not None else (min(30.0, latest["soil_moist"] + 7.0) if payload.irrigate_lightly else latest["soil_moist"])
    temp = payload.soil_temp if payload.soil_temp is not None else (max(18.0, latest["soil_temp"] - 1.8) if payload.irrigate_lightly else latest["soil_temp"])
    return compute_v1_risk(temp, moist, latest["ec"], payload.stage or farm["stage"], farm["history"], weather, applied_trichoderma=payload.apply_trichoderma)


@app.get("/officer/heatmap")
async def officer_heatmap(district: Optional[str] = Query(default=None)):
    farms = [f for f in FARMS_DB.values() if not district or f["district"] == district]
    return {"district": district or "ALL", "farm_count": len(farms), "farms": farms}


@app.post("/alerts/ack")
async def ack_alert(payload: AlertAckIn):
    return {"alert_id": payload.alert_id, "acknowledged": True, "action_type": payload.action_type}


@app.post("/feedback")
async def add_feedback(payload: FeedbackIn):
    FEEDBACK_DB.append(payload.model_dump())
    return {"status": "recorded", "count": len(FEEDBACK_DB)}


@app.post("/advisory/chat")
async def advisory_chat(payload: AdvisoryChatIn):
    if not os.getenv("GEMINI_API_KEY"):
        return {
            "provider": "agronomy-rule-stub",
            "reply": "Apply Trichoderma viride (2.5 kg/ha) and maintain soil moisture at 25–30% via light irrigation.",
        }
    return {"provider": "gemini", "reply": "Gemini advisory endpoint ready."}


@app.post("/vision/triage")
async def vision_triage(payload: VisionTriageIn):
    return {
        "secondary_check_only": True,
        "message": "This is a secondary check only; base primary decisions on the soil-driven pre-symptom risk score.",
    }
