# TerraSense — Pre-Symptom Cumin Wilt Early-Warning Platform

TerraSense predicts **cumin wilt (*Fusarium oxysporum f. sp. cumini*)** infection risk **5–10 days before visible leaf symptoms** across Rajasthan's cumin belt—combining low-cost solar soil sensing, Open-Meteo virtual sensing for zero-hardware farms, per-plot crop rotation memory, English voice advisories (TTS), What-If intervention simulation, and an extension-officer village outbreak heatmap.

---

## Key Features
- **Sensor + Virtual Sensing (Zero-Hardware)**: Accepts live ESP32 node readings (`soil_moist`, `soil_temp`, `ec`, `battery`) via `/ingest/reading`, and estimates soil conditions from Open-Meteo weather + soil texture for farms without hardware (clearly labeled as estimates).
- **Explainable v1 Rule-Based Risk Engine (0–100)**: Combines `SoilTempFit`, `MoistureStress`, `StageWeight`, `FieldMemory`, and `WeatherTrend` into **Safe / Watch / Warning / Critical** with SHAP-style factor contributions and plain-language English explanations.
- **7-Day Risk Forecast & Action Engine**: Generates a 7-day risk trajectory plus actionable English advice on **Trichoderma / seed-treatment timing**, **irrigation adjustment**, and **crop rotation**, playable via English browser TTS.
- **What-If Simulator**: Interactive sliders (`soil_moist`, `soil_temp`, `stage`, `irrigate_lightly`, `apply_trichoderma`) updating 7-day risk live.
- **Officer Outbreak Heatmap**: District filter, Leaflet cluster heatmap, anonymized plot codes, alert logs, and CSV export.
- **Offline-First PWA**: Service worker caching (`vite-plugin-pwa`), offline banner, local cache fallback, and in-app install prompt.
- **WhatsApp-Style Advisory & Secondary Photo Triage**: Gemini-backed English Q&A and leaf photo triage (strictly labeled as a secondary check only, never replacing pre-symptom soil risk).

---

## Provisional Calibration Notice (Accuracy & Honesty)
- All soil thresholds (`24–30°C` optimal fungal band, `27.5°C` peak, `<22%` moisture stress, `>40%` waterlogging, `>2.2 dS/m` EC caution) are **provisional calibration targets** to be validated with **SKRAU (Bikaner)**, **ICAR-CAZRI (Jodhpur)**, and **KVK** agronomists.
- No unmeasured accuracy percentage is claimed.
- **Post-v1 ML Extensions** (`ml/train_extensions.py`): XGBoost/LightGBM training, formal TreeSHAP, Isolation Forest sensor anomaly detection, and feedback-driven retraining are isolated as post-v1 extensions.

---

## Folder Structure
```text
terrasense/
├── apps/web/               # Next.js / Vercel frontend deployment notes
├── apps/api/               # FastAPI + scikit-learn backend (Render/Railway)
├── ml/                     # Post-v1 synthetic data & ML extension scripts
├── iot/                    # ESP32 firmware & Python sensor simulator
├── infra/                  # Supabase PostGIS SQL schema, docker-compose, Vercel & Render configs
├── docs/                   # Architecture documentation
├── .github/workflows/      # CI checks
├── src/                    # Live PWA frontend + shared risk engine + Express server
└── server.ts               # Local full-stack server (port 3000)
```

---

## Local Setup & Running the App

1. **Install dependencies & start live server (Port 3000)**:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000` — 8 seeded Rajasthan farms (6 ESP32 sensor plots + 2 virtual-sensing plots) load immediately.

2. **Run unit tests**:
   ```bash
   npx tsx --test src/lib/riskEngine.test.ts
   ```

3. **Run the IoT Sensor Simulator**:
   ```bash
   python3 iot/simulator.py --url http://localhost:3000 --device ESP32-RJ-103 --steps 5
   ```
   Or click **"Send Simulated Sensor Reading"** directly inside the dashboard.

4. **Standalone FastAPI Backend (for Render/Railway)**:
   ```bash
   cd apps/api
   pip install -r requirements.txt
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```

---

## API Reference
| Endpoint | Purpose |
| :--- | :--- |
| `POST /ingest/reading` | Ingest ESP32 reading (`device_id`, `soil_moist`, `soil_temp`, `ec`, `battery`) |
| `GET /farms` · `POST /farms` | List seeded/registered farms or register a new farm |
| `POST /farms/{id}/history` | Add past crop season & wilt observation (`FieldMemory`) |
| `GET /farms/{id}/readings` | Fetch sensor readings or labeled virtual estimates |
| `GET /farms/{id}/risk` | Get v1 rule-based risk score, SHAP-style drivers & English actions |
| `GET /farms/{id}/forecast` | Get 7-day Open-Meteo-backed risk forecast |
| `POST /farms/{id}/simulate` | Run What-If intervention simulation |
| `GET /officer/heatmap?district=` | Get district/village outbreak cluster heatmap & alert logs |
| `POST /alerts/ack` | Acknowledge alert & record intervention (`trichoderma`, `irrigation_change`) |
| `POST /feedback` | Submit farmer outcome feedback (`disease_observed`) |
| `POST /advisory/chat` | English advisory Q&A (Gemini `gemini-4-hydrogen` or rule-based stub) |
| `POST /vision/triage` | Secondary leaf photo check (never replaces soil risk score) |

---

## Stubbed / Optional External Integrations
- **Gemini API (`GEMINI_API_KEY`)**: When `GEMINI_API_KEY` is configured on the server, `/api/advisory/chat` and `/api/vision/triage` call `gemini-4-hydrogen` via `@google/genai`. If unavailable or offline, both endpoints cleanly fall back to a clearly labeled local agronomic stub.
- **Sentinel Hub / NASA POWER**: Virtual sensing uses live Open-Meteo daily temperature, humidity, precipitation, and `et0_fao_evapotranspiration` paired with soil-type water retention factors (stubbed satellite proxy when Sentinel Hub keys are absent).

---

## Deployment
- **Frontend (Vercel)**: Connect repository, set build command `npm run build` and output `dist`, and apply `infra/vercel.json`.
- **Backend (Render / Railway)**: Deploy `apps/api` using `infra/render.yaml` (`uvicorn main:app --host 0.0.0.0 --port $PORT`).
- **Database (Supabase)**: Run `infra/supabase_schema.sql` in the Supabase SQL Editor (enables PostGIS and creates all 11 tables).

---

## Live 6-Step Demo Sequence
1. **Map & Risk View**: Start on **Farmer Dashboard** and observe Nagaur/Jodhpur plots colored by risk level.
2. **SHAP-Style Explanation**: Select **Ramdev Cumin Plot-A** or **Manglaram North Field** and inspect the 5-factor breakdown.
3. **English Alert & Audio**: Click **"Listen (TTS)"** to hear the English advisory and acknowledge the active alert.
4. **What-If Simulation**: Switch to **What-If Simulator** and click **"Try Light Irrigation + Trichoderma"** to watch 7-day risk drop.
5. **Officer Heatmap**: Open **Officer Heatmap** to view the Nagaur outbreak cluster and export CSV.
6. **Virtual Sensing**: Select **Phalodi Solar Block (Virtual)** to see zero-hardware estimated soil conditions clearly labeled as estimates.
