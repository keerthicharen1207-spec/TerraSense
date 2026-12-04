# TerraSense System Architecture

```
ESP32 Node (Soil Moisture, Temp, EC) --> LoRa/GSM --> MQTT/HTTP --> /ingest/reading
Open-Meteo + Virtual Twin Proxy     ------------------------------> Weather & Virtual Soil
Field History + Crop Stage          ------------------------------> Feature Vector
                                                                           |
                                                                           v
                                                     v1 Rule-Based Risk Engine (0-100 + SHAP-style)
                                                                           |
                         +-------------------------------------------------+-------------------+
                         v                                                 v                   v
               Farmer Hindi PWA (TTS + Alerts)                 Officer Heatmap & CSV     Feedback Loop
```

## Calibration & Honesty Note
All soil temperature (`24–30°C`) and moisture (`<22%` low stress, `>40%` waterlog) bands are **provisional calibration targets** to be validated with SKRAU, ICAR-CAZRI, and KVK agronomists.
