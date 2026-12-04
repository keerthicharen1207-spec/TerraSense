"""TerraSense IoT Simulator (Blueprint §5 & §10).

Publishes realistic ESP32 soil node readings (soil_moist, soil_temp, ec, battery)
to the live /ingest/reading endpoint so the dashboard updates without physical hardware.
Uses Python standard library only (zero external pip dependencies required).
"""

from __future__ import annotations

import argparse
import json
import random
import time
import urllib.request
from datetime import datetime, timezone


def post_reading(base_url: str, device_id: str, moist: float, temp: float, ec: float, battery: int) -> None:
    url = f"{base_url.rstrip('/')}/ingest/reading"
    payload = {
        "device_id": device_id,
        "soil_moist": round(moist, 1),
        "soil_temp": round(temp, 1),
        "ec": round(ec, 2),
        "battery": battery,
        "ts": datetime.now(timezone.utc).isoformat(),
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        body = json.loads(resp.read().decode("utf-8"))
        risk = body.get("risk", {})
        print(
            f"[{payload['ts']}] {device_id} -> moist={payload['soil_moist']}% "
            f"temp={payload['soil_temp']}C -> risk={risk.get('score')}/100 ({risk.get('level')})"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="TerraSense ESP32 Sensor Simulator")
    parser.add_argument("--url", default="http://localhost:3000", help="Backend base URL")
    parser.add_argument("--device", default="ESP32-RJ-103", help="Seeded ESP32 device ID")
    parser.add_argument("--steps", type=int, default=5, help="Number of readings to publish")
    parser.add_argument("--interval", type=float, default=2.0, help="Seconds between readings")
    args = parser.parse_args()

    moist = 23.0
    temp = 25.4
    ec = 1.35
    battery = 91

    for i in range(args.steps):
        # Simulate progressive drying and soil warming into the Fusarium window
        moist = max(16.5, moist - random.uniform(0.9, 1.5))
        temp = min(28.5, temp + random.uniform(0.4, 0.9))
        ec = min(2.4, ec + random.uniform(0.02, 0.08))
        post_reading(args.url, args.device, moist, temp, ec, max(30, battery - i))
        if i < args.steps - 1:
            time.sleep(args.interval)


if __name__ == "__main__":
    main()
