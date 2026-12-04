export type UserRole = 'farmer' | 'officer';

export type CropStage =
  | 'pre_sowing'
  | 'seedling'
  | 'vegetative'
  | 'flowering'
  | 'maturity';

export type RiskLevel = 'Safe' | 'Watch' | 'Warning' | 'Critical';

export type SoilType = 'sandy_loam' | 'loamy_sand' | 'sandy' | 'clay_loam';

export interface User {
  id: string;
  name: string;
  phone: string;
  language: 'hi' | 'en';
  role: UserRole;
}

export interface FarmGeom {
  lat: number;
  lng: number;
}

export interface Farm {
  id: string;
  user_id: string;
  name: string;
  geom: FarmGeom;
  soil_type: SoilType;
  area_ha: number;
  village: string;
  district: string;
  has_sensor: boolean;
}

export interface CropHistory {
  id: string;
  farm_id: string;
  season: string;
  crop: string;
  wilt_observed: boolean;
}

export interface CropCycle {
  id: string;
  farm_id: string;
  variety: string;
  sowing_date: string;
  stage: CropStage;
}

export interface Device {
  id: string;
  farm_id: string;
  type: 'ESP32-LoRa-SoilNode' | 'Virtual-Twin';
  status: 'active' | 'offline' | 'virtual';
  last_seen: string;
}

export interface SensorReading {
  id: string;
  device_id: string;
  farm_id: string;
  ts: string;
  soil_moist: number; // % VWC
  soil_temp: number; // °C
  ec: number; // dS/m
  battery: number; // %
  is_virtual_estimate: boolean;
}

export interface WeatherData {
  id: string;
  farm_id: string;
  ts: string;
  air_temp: number; // °C
  humidity: number; // %
  rain: number; // mm
  et0: number; // mm/day
  source: 'open-meteo' | 'open-meteo+nasa-power-proxy' | 'simulated-fallback';
}

export interface ShapFactorContribution {
  key: 'SoilTempFit' | 'MoistureStress' | 'StageWeight' | 'FieldMemory' | 'WeatherTrend';
  labelHi: string;
  rawScore: number; // 0-100
  weight: number;
  weightedPoints: number;
  shapDelta: number; // centered around neutral baseline for SHAP-style bar
  reasonHi: string;
}

export interface ActionAdvice {
  trichodermaHi: string;
  irrigationHi: string;
  rotationHi: string;
  urgencyHi: string;
}

export interface ForecastDay {
  dayIndex: number;
  date: string;
  dayLabelHi: string;
  air_temp: number;
  humidity: number;
  rain: number;
  et0: number;
  projected_soil_temp: number;
  projected_soil_moist: number;
  score: number;
  level: RiskLevel;
  levelHi: string;
  topReasonHi: string;
}

export interface RiskScore {
  id: string;
  farm_id: string;
  ts: string;
  score: number;
  level: RiskLevel;
  levelHi: string;
  is_virtual_estimate: boolean;
  calibration_notice: string;
  explanationHi: string;
  actionsHi: ActionAdvice;
  forecast_json: ForecastDay[];
  shap_json: ShapFactorContribution[];
}

export interface AlertRecord {
  id: string;
  farm_id: string;
  risk_id: string;
  channel: 'whatsapp' | 'web_push' | 'sms';
  message: string;
  sent_at: string;
  acknowledged: boolean;
  level: RiskLevel;
}

export interface ActionRecord {
  id: string;
  alert_id: string;
  type: 'trichoderma' | 'irrigation_change' | 'rotation_planned' | 'inspection';
  done_at: string;
}

export interface FeedbackRecord {
  id: string;
  farm_id: string;
  ts: string;
  disease_observed: boolean;
  photo_url?: string;
  notes?: string;
}

export interface WhatIfInput {
  soil_moist?: number;
  soil_temp?: number;
  stage?: CropStage;
  irrigate_lightly?: boolean;
  apply_trichoderma?: boolean;
}

export interface WhatIfResult {
  baseline_score: number;
  baseline_level: RiskLevel;
  simulated_score: number;
  simulated_level: RiskLevel;
  simulated_level_hi: string;
  delta: number;
  explanationHi: string;
  actionsHi: ActionAdvice;
  shap_json: ShapFactorContribution[];
  baseline_forecast: ForecastDay[];
  simulated_forecast: ForecastDay[];
}

export interface FarmSummary {
  farm: Farm;
  farmer: User;
  cycle: CropCycle;
  history: CropHistory[];
  device: Device;
  latestReading: SensorReading;
  latestWeather: WeatherData;
  latestRisk: RiskScore;
  alerts: AlertRecord[];
  feedback: FeedbackRecord[];
}
