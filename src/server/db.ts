import fs from 'fs';
import path from 'path';
import {
  computeRiskAssessment,
  estimateVirtualSoilConditions,
} from '../lib/riskEngine';
import type {
  ActionRecord,
  AlertRecord,
  CropCycle,
  CropHistory,
  CropStage,
  Device,
  Farm,
  FarmSummary,
  FeedbackRecord,
  RiskScore,
  SensorReading,
  SoilType,
  WeatherData,
} from '../lib/types';
import { createInitialSeedState, type DatabaseState } from './seedData';
import { fetchOpenMeteoForFarm, type OpenMeteoForecastDay } from './weather';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'terrasense-db.json');

class TerraSenseStore {
  private state: DatabaseState;
  private initialized = false;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed.farms?.length) {
          return parsed;
        }
      }
    } catch {
      // Re-seed if corrupted
    }
    return createInitialSeedState();
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  async ensureInitialized() {
    if (this.initialized) return;
    this.initialized = true;
    if (this.state.risk_scores.length === 0) {
      for (const farm of this.state.farms) {
        await this.recomputeFarmRisk(farm.id, false);
      }
      this.save();
    }
  }

  private getLatestReadingForFarm(farm: Farm, weather: WeatherData): {
    latest: SensorReading;
    historyReadings: SensorReading[];
    recentMoistDropPct: number;
  } {
    const farmReadings = this.state.sensor_readings
      .filter((r) => r.farm_id === farm.id)
      .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());

    if (!farm.has_sensor) {
      const virtualReading = estimateVirtualSoilConditions(
        farm,
        weather,
        farm.id === 'farm-4' ? 6 : 3,
      );
      return {
        latest: virtualReading,
        historyReadings: farmReadings.length ? farmReadings : [virtualReading],
        recentMoistDropPct: farm.id === 'farm-4' ? 3.8 : 1.0,
      };
    }

    const latest = farmReadings[0] ?? estimateVirtualSoilConditions(farm, weather, 3);
    const prev = farmReadings[2] ?? farmReadings[1] ?? latest;
    const recentMoistDropPct = Math.max(0, Number((prev.soil_moist - latest.soil_moist).toFixed(1)));
    return { latest, historyReadings: farmReadings, recentMoistDropPct };
  }

  async recomputeFarmRisk(farmId: string, persistAlert = true): Promise<RiskScore | null> {
    const farm = this.state.farms.find((f) => f.id === farmId);
    if (!farm) return null;

    const cycle = this.state.crop_cycles.find((c) => c.farm_id === farmId)!;
    const history = this.state.crop_history.filter((h) => h.farm_id === farmId);
    const isHighRiskSeed = farm.id === 'farm-1' || farm.id === 'farm-2' || farm.id === 'farm-4';

    const weatherResult = await fetchOpenMeteoForFarm(
      farm.geom.lat,
      farm.geom.lng,
      isHighRiskSeed,
    );

    const weatherEntry: WeatherData = {
      id: `wd-${farm.id}-${Date.now()}`,
      farm_id: farm.id,
      ts: new Date().toISOString(),
      ...weatherResult.current,
    };

    // Replace latest weather record for farm
    this.state.weather_data = [
      weatherEntry,
      ...this.state.weather_data.filter((w) => w.farm_id !== farm.id),
    ];

    const { latest, recentMoistDropPct } = this.getLatestReadingForFarm(farm, weatherEntry);
    if (!farm.has_sensor) {
      // Keep latest virtual reading visible in readings list (cap 8)
      const existing = this.state.sensor_readings.filter((r) => r.farm_id === farm.id);
      this.state.sensor_readings = [
        latest,
        ...existing.slice(0, 7),
        ...this.state.sensor_readings.filter((r) => r.farm_id !== farm.id),
      ];
    }

    const risk = computeRiskAssessment({
      farm,
      cycle,
      history,
      reading: latest,
      weather: weatherEntry,
      forecastWeather: weatherResult.forecast7Days,
      recentMoistDropPct,
    });

    this.state.risk_scores = [
      risk,
      ...this.state.risk_scores.filter((r) => r.farm_id !== farm.id),
    ];

    // Surface alert automatically when risk reaches Warning or Critical
    if ((risk.level === 'Warning' || risk.level === 'Critical') && (persistAlert || this.state.alerts.filter((a) => a.farm_id === farm.id).length === 0)) {
      const existingUnack = this.state.alerts.find(
        (a) => a.farm_id === farm.id && !a.acknowledged && a.level === risk.level,
      );
      if (!existingUnack) {
        const alert: AlertRecord = {
          id: `al-${farm.id}-${Date.now()}`,
          farm_id: farm.id,
          risk_id: risk.id,
          channel: 'whatsapp',
          message: `TerraSense Alert (${farm.name}): ${risk.levelHi} risk (${risk.score}/100). ${risk.actionsHi.trichodermaHi}`,
          sent_at: new Date().toISOString(),
          acknowledged: false,
          level: risk.level,
        };
        this.state.alerts = [alert, ...this.state.alerts];
      }
    }

    this.save();
    return risk;
  }

  async getAllFarmSummaries(): Promise<FarmSummary[]> {
    await this.ensureInitialized();
    return this.state.farms.map((farm) => this.buildSummary(farm)!);
  }

  async getFarmSummary(farmId: string): Promise<FarmSummary | null> {
    await this.ensureInitialized();
    const farm = this.state.farms.find((f) => f.id === farmId);
    if (!farm) return null;
    return this.buildSummary(farm);
  }

  private buildSummary(farm: Farm): FarmSummary | null {
    const farmer =
      this.state.users.find((u) => u.id === farm.user_id) ?? this.state.users[0];
    const cycle = this.state.crop_cycles.find((c) => c.farm_id === farm.id)!;
    const history = this.state.crop_history.filter((h) => h.farm_id === farm.id);
    const device = this.state.devices.find((d) => d.farm_id === farm.id)!;
    const latestWeather = this.state.weather_data.find((w) => w.farm_id === farm.id)!;
    const { latest } = this.getLatestReadingForFarm(farm, latestWeather);
    const latestRisk = this.state.risk_scores.find((r) => r.farm_id === farm.id)!;
    const alerts = this.state.alerts.filter((a) => a.farm_id === farm.id);
    const feedback = this.state.feedback.filter((fb) => fb.farm_id === farm.id);

    return {
      farm,
      farmer,
      cycle,
      history,
      device,
      latestReading: latest,
      latestWeather,
      latestRisk,
      alerts,
      feedback,
    };
  }

  async ingestReading(payload: {
    device_id: string;
    soil_moist: number;
    soil_temp: number;
    ec: number;
    battery?: number;
    ts?: string;
  }) {
    await this.ensureInitialized();
    const device = this.state.devices.find((d) => d.id === payload.device_id);
    if (!device) {
      return null;
    }

    const reading: SensorReading = {
      id: `sr-${device.farm_id}-${Date.now()}`,
      device_id: device.id,
      farm_id: device.farm_id,
      ts: payload.ts ?? new Date().toISOString(),
      soil_moist: Number(payload.soil_moist.toFixed(1)),
      soil_temp: Number(payload.soil_temp.toFixed(1)),
      ec: Number(payload.ec.toFixed(2)),
      battery: payload.battery ?? 92,
      is_virtual_estimate: false,
    };

    device.last_seen = reading.ts;
    device.status = 'active';

    this.state.sensor_readings = [reading, ...this.state.sensor_readings].slice(0, 250);
    const risk = await this.recomputeFarmRisk(device.farm_id, true);
    return { reading, risk };
  }

  async getReadingsForFarm(farmId: string) {
    await this.ensureInitialized();
    const farm = this.state.farms.find((f) => f.id === farmId);
    if (!farm) return null;
    const readings = this.state.sensor_readings
      .filter((r) => r.farm_id === farmId)
      .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
    const weather = this.state.weather_data.find((w) => w.farm_id === farmId);
    return { farm, readings, weather };
  }

  async registerFarm(input: {
    name: string;
    farmer_name: string;
    phone?: string;
    village: string;
    district: string;
    soil_type: SoilType;
    area_ha: number;
    lat: number;
    lng: number;
    has_sensor: boolean;
    variety: string;
    stage: CropStage;
    prior_cumin_years: number;
    past_wilt_observed: boolean;
  }): Promise<FarmSummary> {
    await this.ensureInitialized();
    const userId = `u-farmer-${Date.now()}`;
    const farmId = `farm-${Date.now()}`;
    const deviceId = input.has_sensor ? `ESP32-RJ-${Math.floor(200 + Math.random() * 700)}` : `VIRTUAL-${farmId}`;

    this.state.users.push({
      id: userId,
      name: input.farmer_name,
      phone: input.phone || '+91-9829000000',
      language: 'en',
      role: 'farmer',
    });

    const farm: Farm = {
      id: farmId,
      user_id: userId,
      name: input.name,
      geom: { lat: input.lat, lng: input.lng },
      soil_type: input.soil_type,
      area_ha: input.area_ha,
      village: input.village,
      district: input.district,
      has_sensor: input.has_sensor,
    };
    this.state.farms.push(farm);

    const cycle: CropCycle = {
      id: `cc-${farmId}`,
      farm_id: farmId,
      variety: input.variety || 'GC-4',
      sowing_date: new Date().toISOString().slice(0, 10),
      stage: input.stage,
    };
    this.state.crop_cycles.push(cycle);

    for (let y = 0; y < input.prior_cumin_years; y++) {
      this.state.crop_history.push({
        id: `ch-${farmId}-${y}`,
        farm_id: farmId,
        season: `Rabi ${2025 - y}-${26 - y}`,
        crop: 'Cumin',
        wilt_observed: y === 0 ? input.past_wilt_observed : false,
      });
    }
    if (input.prior_cumin_years === 0) {
      this.state.crop_history.push({
        id: `ch-${farmId}-0`,
        farm_id: farmId,
        season: 'Rabi 2025-26',
        crop: 'Mustard',
        wilt_observed: false,
      });
    }

    const device: Device = {
      id: deviceId,
      farm_id: farmId,
      type: input.has_sensor ? 'ESP32-LoRa-SoilNode' : 'Virtual-Twin',
      status: input.has_sensor ? 'active' : 'virtual',
      last_seen: new Date().toISOString(),
    };
    this.state.devices.push(device);

    if (input.has_sensor) {
      this.state.sensor_readings.unshift({
        id: `sr-${farmId}-init`,
        device_id: deviceId,
        farm_id: farmId,
        ts: new Date().toISOString(),
        soil_moist: 23.5,
        soil_temp: 25.8,
        ec: 1.3,
        battery: 95,
        is_virtual_estimate: false,
      });
    }

    await this.recomputeFarmRisk(farmId, true);
    return this.buildSummary(farm)!;
  }

  async addCropHistory(
    farmId: string,
    entry: { season: string; crop: string; wilt_observed: boolean },
  ) {
    await this.ensureInitialized();
    const farm = this.state.farms.find((f) => f.id === farmId);
    if (!farm) return null;

    const record: CropHistory = {
      id: `ch-${farmId}-${Date.now()}`,
      farm_id: farmId,
      season: entry.season,
      crop: entry.crop,
      wilt_observed: entry.wilt_observed,
    };
    this.state.crop_history.unshift(record);
    const risk = await this.recomputeFarmRisk(farmId, true);
    return { record, risk };
  }

  async acknowledgeAlert(alertId: string, actionType?: ActionRecord['type']) {
    await this.ensureInitialized();
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) return null;

    alert.acknowledged = true;
    let action: ActionRecord | undefined;
    if (actionType) {
      action = {
        id: `act-${Date.now()}`,
        alert_id: alertId,
        type: actionType,
        done_at: new Date().toISOString(),
      };
      this.state.actions.unshift(action);
    }
    this.save();
    return { alert, action };
  }

  async addFeedback(input: {
    farm_id: string;
    disease_observed: boolean;
    photo_url?: string;
    notes?: string;
  }) {
    await this.ensureInitialized();
    const farm = this.state.farms.find((f) => f.id === input.farm_id);
    if (!farm) return null;

    const fb: FeedbackRecord = {
      id: `fb-${Date.now()}`,
      farm_id: input.farm_id,
      ts: new Date().toISOString(),
      disease_observed: input.disease_observed,
      photo_url: input.photo_url,
      notes: input.notes,
    };
    this.state.feedback.unshift(fb);

    // If farmer observed wilt, record in history so FieldMemory updates honestly
    if (input.disease_observed) {
      this.state.crop_history.unshift({
        id: `ch-fb-${Date.now()}`,
        farm_id: input.farm_id,
        season: 'Current Rabi 2026-27',
        crop: 'Cumin',
        wilt_observed: true,
      });
      await this.recomputeFarmRisk(input.farm_id, true);
    } else {
      this.save();
    }

    return fb;
  }

  async getForecastWeatherForFarm(farmId: string): Promise<OpenMeteoForecastDay[]> {
    const farm = this.state.farms.find((f) => f.id === farmId);
    if (!farm) return [];
    const isHighRisk = farm.id === 'farm-1' || farm.id === 'farm-2' || farm.id === 'farm-4';
    const w = await fetchOpenMeteoForFarm(farm.geom.lat, farm.geom.lng, isHighRisk);
    return w.forecast7Days;
  }

  async getOfficerHeatmap(districtFilter?: string) {
    await this.ensureInitialized();
    const summaries = await this.getAllFarmSummaries();
    const filtered = districtFilter && districtFilter !== 'ALL'
      ? summaries.filter((s) => s.farm.district === districtFilter)
      : summaries;

    // Group by village/district to detect clusters (>=2 farms with Warning/Critical in same district)
    const districtMap = new Map<
      string,
      {
        district: string;
        farms: number;
        highRiskFarms: number;
        avgScore: number;
        villages: Set<string>;
        latSum: number;
        lngSum: number;
      }
    >();

    for (const s of filtered) {
      const d = s.farm.district;
      const entry = districtMap.get(d) ?? {
        district: d,
        farms: 0,
        highRiskFarms: 0,
        avgScore: 0,
        villages: new Set<string>(),
        latSum: 0,
        lngSum: 0,
      };
      entry.farms += 1;
      if (s.latestRisk.level === 'Warning' || s.latestRisk.level === 'Critical') {
        entry.highRiskFarms += 1;
      }
      entry.avgScore += s.latestRisk.score;
      entry.villages.add(s.farm.village);
      entry.latSum += s.farm.geom.lat;
      entry.lngSum += s.farm.geom.lng;
      districtMap.set(d, entry);
    }

    const clusters = Array.from(districtMap.values()).map((c) => {
      const avg = Math.round(c.avgScore / Math.max(1, c.farms));
      return {
        district: c.district,
        farmCount: c.farms,
        highRiskCount: c.highRiskFarms,
        avgRiskScore: avg,
        isOutbreakCluster: c.highRiskFarms >= 2 || avg >= 60,
        villages: Array.from(c.villages),
        centroid: {
          lat: Number((c.latSum / c.farms).toFixed(4)),
          lng: Number((c.lngSum / c.farms).toFixed(4)),
        },
      };
    });

    const points = filtered.map((s) => ({
      farm_id: s.farm.id,
      anonymized_plot_code: `PLOT-${s.farm.id.toUpperCase()}`,
      village: s.farm.village,
      district: s.farm.district,
      lat: s.farm.geom.lat,
      lng: s.farm.geom.lng,
      score: s.latestRisk.score,
      level: s.latestRisk.level,
      levelHi: s.latestRisk.levelHi,
      has_sensor: s.farm.has_sensor,
      is_virtual_estimate: s.latestReading.is_virtual_estimate,
      stage: s.cycle.stage,
      top_reason_hi: s.latestRisk.shap_json[0]?.reasonHi ?? '',
    }));

    const allAlerts = this.state.alerts.map((a) => {
      const f = this.state.farms.find((fm) => fm.id === a.farm_id);
      const plotCode = `PLOT-${a.farm_id.toUpperCase()}`;
      const anonymizedMessage = f
        ? a.message.replace(f.name, plotCode)
        : a.message;
      return {
        ...a,
        message: anonymizedMessage,
        farm_name: plotCode,
        village: f?.village ?? '',
        district: f?.district ?? '',
      };
    });

    const districts = Array.from(new Set(this.state.farms.map((f) => f.district)));

    return {
      districts,
      clusters,
      points,
      alerts: allAlerts,
      actions: this.state.actions,
      feedbackCount: this.state.feedback.length,
    };
  }

  async stepDemoSimulation(farmId?: string) {
    await this.ensureInitialized();
    const targetId = farmId || 'farm-3';
    const farm = this.state.farms.find((f) => f.id === targetId && f.has_sensor) ?? this.state.farms.find((f) => f.has_sensor);
    if (!farm) return null;

    const latestWeather = this.state.weather_data.find((w) => w.farm_id === farm.id)!;
    const { latest } = this.getLatestReadingForFarm(farm, latestWeather);

    // Push farm-3 into Warning/Amber territory on demo step (or oscillate other sensor farms realistically)
    const nextMoist =
      farm.id === 'farm-3'
        ? Math.max(17.8, Number((latest.soil_moist - 2.4).toFixed(1)))
        : Number((latest.soil_moist + (Math.random() > 0.5 ? -1.1 : 0.8)).toFixed(1));
    const nextTemp =
      farm.id === 'farm-3'
        ? Math.min(28.0, Number((latest.soil_temp + 1.4).toFixed(1)))
        : Number((latest.soil_temp + (Math.random() > 0.5 ? 0.6 : -0.4)).toFixed(1));

    const dev = this.state.devices.find((d) => d.farm_id === farm.id)!;
    return this.ingestReading({
      device_id: dev.id,
      soil_moist: nextMoist,
      soil_temp: nextTemp,
      ec: Number((latest.ec + 0.06).toFixed(2)),
      battery: Math.max(40, latest.battery - 1),
    });
  }
}

export const store = new TerraSenseStore();
