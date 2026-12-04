/*
 * TerraSense Solar Soil Node — ESP32 + Capacitive Soil Moisture + DS18B20 + EC Probe
 * Sends JSON payload to FastAPI/Express /ingest/reading or over MQTT (HiveMQ).
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <OneWire.h>
#include <DallasTemperature.h>

const char* DEVICE_ID = "ESP32-RJ-101";
const char* INGEST_URL = "http://localhost:3000/ingest/reading";
const int MOISTURE_PIN = 34;
const int ONE_WIRE_BUS = 4;
const int EC_PIN = 35;

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

void setup() {
  Serial.begin(115200);
  sensors.begin();
}

void loop() {
  sensors.requestTemperatures();
  float soilTemp = sensors.getTempCByIndex(0);
  int rawMoist = analogRead(MOISTURE_PIN);
  float soilMoist = map(rawMoist, 3200, 1200, 10, 45);
  float ecVal = (analogRead(EC_PIN) / 4095.0) * 3.3;

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(INGEST_URL);
    http.addHeader("Content-Type", "application/json");
    String payload = String("{\"device_id\":\"") + DEVICE_ID +
      "\",\"soil_moist\":" + String(soilMoist, 1) +
      ",\"soil_temp\":" + String(soilTemp, 1) +
      ",\"ec\":" + String(ecVal, 2) +
      ",\"battery\":90}";
    http.POST(payload);
    http.end();
  }
  delay(900000); // 15 min solar sleep cycle
}
