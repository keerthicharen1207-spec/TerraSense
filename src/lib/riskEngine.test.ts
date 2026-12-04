import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFieldMemory,
  computeMoistureStress,
  computeRiskAssessment,
  computeSoilTempFit,
  estimateVirtualSoilConditions,
  mapScoreToLevel,
  PROVISIONAL_CALIBRATION_TARGETS,
  simulateWhatIf,
} from './riskEngine';
import type { CropCycle, CropHistory, Farm, SensorReading, WeatherData } from './types';

const sampleFarm: Farm = {
  id: 'farm-test-1',
  user_id: 'u-1',
  name: 'Ramdev Cumin Plot',
  geom: { lat: 27.19, lng: 73.74 },
  soil_type: 'sandy_loam',
  area_ha: 2.4,
  village: 'Khinvsar',
  district: 'Nagaur',
  has_sensor: true,
};

const sampleCycle: CropCycle = {
  id: 'cyc-1',
  farm_id: 'farm-test-1',
  variety: 'GC-4',
  sowing_date: '2026-11-10',
  stage: 'flowering',
};

const highRiskHistory: CropHistory[] = [
  { id: 'h-1', farm_id: 'farm-test-1', season: 'Rabi 2025-26', crop: 'Cumin', wilt_observed: true },
  { id: 'h-2', farm_id: 'farm-test-1', season: 'Rabi 2024-25', crop: 'Cumin', wilt_observed: false },
  { id: 'h-3', farm_id: 'farm-test-1', season: 'Rabi 2023-24', crop: 'Cumin', wilt_observed: true },
];

const cleanHistory: CropHistory[] = [
  { id: 'h-4', farm_id: 'farm-test-1', season: 'Rabi 2025-26', crop: 'Mustard', wilt_observed: false },
  { id: 'h-5', farm_id: 'farm-test-1', season: 'Rabi 2024-25', crop: 'Pearl Millet', wilt_observed: false },
];

const sampleWeather: WeatherData = {
  id: 'w-1',
  farm_id: 'farm-test-1',
  ts: '2026-12-03T10:00:00Z',
  air_temp: 30.5,
  humidity: 32,
  rain: 0,
  et0: 4.8,
  source: 'open-meteo',
};

const forecast7Days = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-12-0${i + 3}`,
  air_temp: 29.5 + (i % 2),
  humidity: 34,
  rain: 0,
  et0: 4.6,
}));

test('calibration targets are explicitly marked provisional', () => {
  assert.equal(PROVISIONAL_CALIBRATION_TARGETS.status, 'PROVISIONAL_CALIBRATION_TARGET');
  assert.match(PROVISIONAL_CALIBRATION_TARGETS.noticeHi, /SKRAU/);
});

test('soil temperature fit peaks in the 24-30C Fusarium band', () => {
  const optimal = computeSoilTempFit(27.5);
  const cool = computeSoilTempFit(15.0);
  assert.ok(optimal.score >= 95);
  assert.ok(cool.score < 25);
});

test('moisture stress rises when moisture drops below 22% or waterlogs above 38%', () => {
  const balanced = computeMoistureStress(28, 1.1, 0);
  const dry = computeMoistureStress(16, 1.1, 4);
  const wet = computeMoistureStress(42, 1.1, 0);
  assert.ok(balanced.score < 25);
  assert.ok(dry.score > 70);
  assert.ok(wet.score > 55);
});

test('field memory strongly separates repeated wilt plots from rotated plots', () => {
  const bad = computeFieldMemory(highRiskHistory);
  const good = computeFieldMemory(cleanHistory);
  assert.ok(bad.score >= 85);
  assert.ok(good.score <= 25);
});

test('full risk assessment outputs normalized 0-100 score, 7-day forecast, and 5 SHAP factors', () => {
  const highReading: SensorReading = {
    id: 'r-1',
    device_id: 'esp-1',
    farm_id: sampleFarm.id,
    ts: '2026-12-03T10:00:00Z',
    soil_moist: 17.5,
    soil_temp: 28.0,
    ec: 1.5,
    battery: 88,
    is_virtual_estimate: false,
  };

  const risk = computeRiskAssessment({
    farm: sampleFarm,
    cycle: sampleCycle,
    history: highRiskHistory,
    reading: highReading,
    weather: sampleWeather,
    forecastWeather: forecast7Days,
    recentMoistDropPct: 4.2,
  });

  assert.ok(risk.score >= 75);
  assert.equal(risk.level, 'Critical');
  assert.equal(risk.forecast_json.length, 7);
  assert.equal(risk.shap_json.length, 5);
  assert.match(risk.actionsHi.trichodermaHi, /Trichoderma/);
});

test('what-if simulator reduces risk when irrigating lightly and applying Trichoderma', () => {
  const stressedReading: SensorReading = {
    id: 'r-2',
    device_id: 'esp-1',
    farm_id: sampleFarm.id,
    ts: '2026-12-03T10:00:00Z',
    soil_moist: 18.0,
    soil_temp: 28.2,
    ec: 1.4,
    battery: 90,
    is_virtual_estimate: false,
  };

  const sim = simulateWhatIf({
    farm: sampleFarm,
    cycle: sampleCycle,
    history: highRiskHistory,
    reading: stressedReading,
    weather: sampleWeather,
    forecastWeather: forecast7Days,
    input: {
      irrigate_lightly: true,
      apply_trichoderma: true,
    },
  });

  assert.ok(sim.simulated_score < sim.baseline_score);
  assert.ok(sim.delta <= -15);
  assert.equal(sim.simulated_forecast.length, 7);
});

test('virtual sensing clearly marks readings as virtual estimates', () => {
  const est = estimateVirtualSoilConditions(
    { id: 'farm-v', soil_type: 'loamy_sand' },
    sampleWeather,
    5,
  );
  assert.equal(est.is_virtual_estimate, true);
  assert.ok(est.soil_temp > 15 && est.soil_temp < 38);
  assert.ok(est.soil_moist >= 10 && est.soil_moist <= 46);
  assert.equal(mapScoreToLevel(75), 'Critical');
  assert.equal(mapScoreToLevel(55), 'Warning');
  assert.equal(mapScoreToLevel(30), 'Watch');
  assert.equal(mapScoreToLevel(29), 'Safe');
});
