import type {
  ActionAdvice,
  CropCycle,
  CropHistory,
  CropStage,
  Farm,
  ForecastDay,
  RiskLevel,
  RiskScore,
  SensorReading,
  ShapFactorContribution,
  WeatherData,
  WhatIfInput,
  WhatIfResult,
} from './types';

/**
 * PROVISIONAL CALIBRATION TARGETS
 * As required by TerraSense Blueprint §1 & §15:
 * Exact soil temperature and moisture bands are provisional epidemiological targets
 * to be validated with SKRAU (Bikaner), ICAR-CAZRI (Jodhpur), and KVK agronomists.
 * Do NOT treat these as field-validated accuracy guarantees.
 */
export const PROVISIONAL_CALIBRATION_TARGETS = {
  status: 'PROVISIONAL_CALIBRATION_TARGET' as const,
  noticeHi:
    'Provisional Calibration Target: Soil temperature and moisture thresholds are initial epidemiological targets pending field validation with SKRAU, ICAR-CAZRI, and KVK agronomists.',
  soilTempOptimalBandC: [24.0, 30.0] as const,
  soilTempPeakC: 27.5,
  moistureLowStressPct: 22.0,
  moistureOptimalRangePct: [25.0, 34.0] as const,
  moistureWaterlogPct: 40.0,
  ecSalinityCautionDsM: 2.2,
  weights: {
    SoilTempFit: 0.26,
    MoistureStress: 0.22,
    StageWeight: 0.18,
    FieldMemory: 0.22,
    WeatherTrend: 0.12,
  },
} as const;

export const STAGE_LABELS_HI: Record<CropStage, string> = {
  pre_sowing: 'Pre-Sowing Prep',
  seedling: 'Seedling Stage',
  vegetative: 'Vegetative Growth',
  flowering: 'Flowering & Seed Set',
  maturity: 'Maturity / Harvest',
};

export const SOIL_TYPE_LABELS_HI: Record<Farm['soil_type'], string> = {
  sandy_loam: 'Sandy Loam',
  loamy_sand: 'Loamy Sand',
  sandy: 'Sandy',
  clay_loam: 'Clay Loam',
};

export const RISK_LEVEL_LABELS_HI: Record<RiskLevel, string> = {
  Safe: 'Safe',
  Watch: 'Watch',
  Warning: 'Warning',
  Critical: 'Critical',
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function mapScoreToLevel(score: number): RiskLevel {
  if (score >= 75) return 'Critical';
  if (score >= 55) return 'Warning';
  if (score >= 30) return 'Watch';
  return 'Safe';
}

/**
 * SoilTempFit (0–100):
 * Fusarium oxysporum f. sp. cumini infection risk rises sharply between 24°C and 30°C,
 * peaking near 27.5°C in warm arid Rajasthan soils.
 */
export function computeSoilTempFit(soilTempC: number): {
  score: number;
  reasonHi: string;
} {
  const peak = PROVISIONAL_CALIBRATION_TARGETS.soilTempPeakC;
  const dist = Math.abs(soilTempC - peak);
  const raw = Math.round(100 * Math.exp(-(dist * dist) / (2 * 4.2 * 4.2)));
  const score = clamp(raw, 5, 100);

  let reasonHi = `Soil temp ${soilTempC.toFixed(1)}°C (low-risk thermal band)`;
  if (soilTempC >= 24 && soilTempC <= 31) {
    reasonHi = `Soil temp ${soilTempC.toFixed(1)}°C — optimal Fusarium growth band (24–30°C provisional target)`;
  } else if (soilTempC > 31) {
    reasonHi = `Soil temp ${soilTempC.toFixed(1)}°C — elevated heat stress on roots`;
  } else if (soilTempC >= 20) {
    reasonHi = `Soil temp ${soilTempC.toFixed(1)}°C — moderate fungal suitability`;
  }
  return { score, reasonHi };
}

/**
 * MoistureStress (0–100):
 * Both moisture dipping (<22% VWC causing root micro-cracks/stress) and excess waterlogging (>39% VWC)
 * elevate Fusarium entry. Also accounts for high EC salinity stress (>2.2 dS/m).
 */
export function computeMoistureStress(
  soilMoistPct: number,
  ecDsM = 1.1,
  recentMoistDropPct = 0,
): {
  score: number;
  reasonHi: string;
} {
  let stress = 14;
  let reasonHi = `Soil moisture ${soilMoistPct.toFixed(1)}% (balanced moisture)`;

  if (soilMoistPct < 25) {
    const deficit = 25 - soilMoistPct;
    stress = 22 + deficit * 5.2;
    reasonHi = `Soil moisture dropped to ${soilMoistPct.toFixed(1)}% — dry root-zone stress`;
  } else if (soilMoistPct > 35) {
    const excess = soilMoistPct - 35;
    stress = 24 + excess * 5.5;
    reasonHi = `Soil moisture ${soilMoistPct.toFixed(1)}% — excess wetness and root hypoxia risk`;
  }

  if (recentMoistDropPct > 3) {
    stress += Math.min(20, recentMoistDropPct * 2.4);
    reasonHi = `Moisture dipping sharply (${soilMoistPct.toFixed(1)}%, -${recentMoistDropPct.toFixed(1)}%) — acute stress`;
  }

  if (ecDsM > PROVISIONAL_CALIBRATION_TARGETS.ecSalinityCautionDsM) {
    stress += Math.min(14, (ecDsM - 2.2) * 8);
    reasonHi += ` · elevated salinity (EC ${ecDsM.toFixed(1)} dS/m)`;
  }

  return { score: clamp(Math.round(stress), 6, 100), reasonHi };
}

/**
 * StageWeight (0–100):
 * Blueprint §3: seedling and flowering stages weighted higher.
 */
export function computeStageWeight(stage: CropStage): {
  score: number;
  reasonHi: string;
} {
  const weights: Record<CropStage, number> = {
    pre_sowing: 35,
    seedling: 82,
    vegetative: 52,
    flowering: 92,
    maturity: 28,
  };
  const score = weights[stage] ?? 50;
  const label = STAGE_LABELS_HI[stage] ?? stage;
  const highNote =
    stage === 'seedling' || stage === 'flowering'
      ? ' — peak susceptibility crop stage'
      : ' — moderate susceptibility stage';
  return {
    score,
    reasonHi: `${label}${highNote}`,
  };
}

/**
 * FieldMemory (0–100):
 * Soil-borne Fusarium inoculum accumulates with repeated cumin cropping & prior wilt observations.
 */
export function computeFieldMemory(history: CropHistory[]): {
  score: number;
  consecutiveCuminYears: number;
  wiltEvents: number;
  reasonHi: string;
} {
  const sorted = [...history].sort((a, b) => b.season.localeCompare(a.season));
  let cuminSeasons = 0;
  let consecutiveCumin = 0;
  let streakActive = true;
  let wiltEvents = 0;

  for (const row of sorted) {
    const isCumin =
      row.crop.toLowerCase().includes('cumin') ||
      row.crop.toLowerCase().includes('jeera');
    if (isCumin) {
      cuminSeasons += 1;
      if (streakActive) consecutiveCumin += 1;
    } else {
      streakActive = false;
    }
    if (row.wilt_observed) {
      wiltEvents += 1;
    }
  }

  let score = 12 + cuminSeasons * 16 + consecutiveCumin * 8 + wiltEvents * 24;
  if (cuminSeasons === 0 && wiltEvents === 0) {
    score = 12;
  }
  score = clamp(Math.round(score), 8, 100);

  let reasonHi = 'Balanced crop rotation (no prior wilt history)';
  if (wiltEvents > 0 && consecutiveCumin >= 2) {
    reasonHi = `${consecutiveCumin} consecutive years of cumin + ${wiltEvents} prior wilt event(s) (high inoculum load)`;
  } else if (wiltEvents > 0) {
    reasonHi = `${wiltEvents} prior wilt outbreak(s) recorded on plot (active field memory)`;
  } else if (consecutiveCumin >= 2) {
    reasonHi = `${consecutiveCumin} consecutive cumin seasons (rotation advised)`;
  } else if (cuminSeasons === 1) {
    reasonHi = 'Cumin grown last season (moderate field memory)';
  }

  return { score, consecutiveCuminYears: consecutiveCumin, wiltEvents, reasonHi };
}

/**
 * WeatherTrend (0–100):
 * High air temp (26–35°C) + high ET0 (>4 mm/day) + zero rain accelerates soil drying and warming.
 */
export function computeWeatherTrend(weather: Pick<WeatherData, 'air_temp' | 'humidity' | 'rain' | 'et0'>): {
  score: number;
  reasonHi: string;
} {
  let score = 25;
  if (weather.air_temp >= 25 && weather.air_temp <= 34) {
    score += 32;
  } else if (weather.air_temp > 34) {
    score += 24;
  }

  if (weather.et0 >= 4.2) {
    score += 22;
  } else if (weather.et0 >= 3.0) {
    score += 12;
  }

  if (weather.rain > 8) {
    score -= 10;
  } else if (weather.rain === 0 && weather.humidity < 40) {
    score += 15;
  }

  score = clamp(Math.round(score), 10, 100);
  const reasonHi = `Air temp ${weather.air_temp.toFixed(1)}°C, ET0 ${weather.et0.toFixed(1)} mm/day, rain ${weather.rain.toFixed(1)} mm`;
  return { score, reasonHi };
}

export function buildActionAdvice(
  level: RiskLevel,
  stage: CropStage,
  soilMoist: number,
  fieldMemoryScore: number,
  appliedTrichoderma = false,
): ActionAdvice {
  let trichodermaHi = '';
  if (appliedTrichoderma) {
    trichodermaHi =
      'Trichoderma application logged: maintain light uniform soil moisture for 7–10 days to keep bio-control active around roots.';
  } else if (stage === 'pre_sowing') {
    trichodermaHi =
      'Treat seeds with Trichoderma viride (4–8 g/kg seed) before sowing and incorporate 2.5 kg Trichoderma enriched in 50 kg well-rotted FYM.';
  } else if (level === 'Critical' || level === 'Warning') {
    trichodermaHi =
      'Apply Trichoderma viride/harzianum (2.5 kg/ha via soil drenching or irrigation water) in the root zone within 48 hours.';
  } else {
    trichodermaHi =
      'Schedule preventive Trichoderma bio-control (2 kg/ha) with your next planned light irrigation cycle.';
  }

  let irrigationHi = '';
  if (soilMoist < 22) {
    irrigationHi =
      'Soil moisture is low — apply light, uniform irrigation (sprinkler or drip) in early morning or evening; avoid severe drying.';
  } else if (soilMoist > 35) {
    irrigationHi =
      'Excess moisture detected — pause irrigation for 4–5 days and ensure proper field drainage to prevent root hypoxia.';
  } else {
    irrigationHi =
      'Keep normal irrigation intervals; avoid heavy midday flooding so soil temperature does not spike.';
  }

  const rotationHi =
    fieldMemoryScore >= 55
      ? 'Avoid planting cumin on this plot next season — rotate with mustard, pearl millet, or cluster bean for 2–3 cycles.'
      : 'Current rotation is balanced; continue alternating cumin with oilseeds or pulses in future seasons.';

  const urgencyHi =
    level === 'Critical'
      ? 'Critical Alert: High Fusarium infection probability in the next 5–7 days — start preventive measures today.'
      : level === 'Warning'
        ? 'Warning Level: Apply root protection and moisture stabilization before visible leaf symptoms appear.'
        : level === 'Watch'
          ? 'Watch Level: Re-check soil moisture and temperature trends within 48 hours.'
          : 'Safe Status: Continue routine monitoring and balanced irrigation.';

  return {
    trichodermaHi,
    irrigationHi,
    rotationHi,
    urgencyHi,
  };
}

/**
 * Virtual sensing estimator for zero-hardware farms (Blueprint §1 & §3):
 * Derives estimated soil temperature, moisture, and EC from Open-Meteo + soil texture.
 */
export function estimateVirtualSoilConditions(
  farm: Pick<Farm, 'id' | 'soil_type'>,
  weather: Pick<WeatherData, 'air_temp' | 'humidity' | 'rain' | 'et0'>,
  daysSinceLastRainOrIrrigation = 4,
): SensorReading {
  const soilTempBias =
    farm.soil_type === 'sandy' ? 1.4 : farm.soil_type === 'sandy_loam' ? 0.9 : 0.4;
  const estSoilTemp = clamp(
    Number((weather.air_temp * 0.89 + soilTempBias).toFixed(1)),
    12,
    40,
  );

  const waterRetentionBase =
    farm.soil_type === 'clay_loam'
      ? 31
      : farm.soil_type === 'sandy_loam'
        ? 25
        : farm.soil_type === 'loamy_sand'
          ? 22
          : 19;

  const moistureLoss = weather.et0 * 1.35 + daysSinceLastRainOrIrrigation * 0.85;
  const moistureGain = weather.rain * 0.75 + (weather.humidity - 45) * 0.08;
  const estSoilMoist = clamp(
    Number((waterRetentionBase - moistureLoss + moistureGain).toFixed(1)),
    10,
    46,
  );

  const estEc =
    farm.soil_type === 'clay_loam' ? 1.65 : farm.soil_type === 'sandy' ? 1.05 : 1.28;

  return {
    id: `virtual-${farm.id}-${Date.now()}`,
    device_id: `virtual-twin-${farm.id}`,
    farm_id: farm.id,
    ts: new Date().toISOString(),
    soil_moist: estSoilMoist,
    soil_temp: estSoilTemp,
    ec: estEc,
    battery: 100,
    is_virtual_estimate: true,
  };
}

export function computeRiskAssessment(params: {
  farm: Farm;
  cycle: CropCycle;
  history: CropHistory[];
  reading: SensorReading;
  weather: WeatherData;
  forecastWeather: Array<Pick<WeatherData, 'air_temp' | 'humidity' | 'rain' | 'et0'> & { date: string }>;
  recentMoistDropPct?: number;
  appliedTrichoderma?: boolean;
}): RiskScore {
  const {
    farm,
    cycle,
    history,
    reading,
    weather,
    forecastWeather,
    recentMoistDropPct = 0,
    appliedTrichoderma = false,
  } = params;

  const w = PROVISIONAL_CALIBRATION_TARGETS.weights;
  const tempFit = computeSoilTempFit(reading.soil_temp);
  const moistStress = computeMoistureStress(
    reading.soil_moist,
    reading.ec,
    recentMoistDropPct,
  );
  const stageWt = computeStageWeight(cycle.stage);
  const fieldMem = computeFieldMemory(history);
  const weatherTr = computeWeatherTrend(weather);

  let rawTotal =
    w.SoilTempFit * tempFit.score +
    w.MoistureStress * moistStress.score +
    w.StageWeight * stageWt.score +
    w.FieldMemory * fieldMem.score +
    w.WeatherTrend * weatherTr.score;

  if (appliedTrichoderma) {
    rawTotal -= 14;
  }

  const score = clamp(Math.round(rawTotal), 0, 100);
  const level = mapScoreToLevel(score);
  const levelHi = RISK_LEVEL_LABELS_HI[level];

  const rawFactors: ShapFactorContribution[] = [
    {
      key: 'SoilTempFit',
      labelHi: 'Soil Temperature Fit',
      rawScore: tempFit.score,
      weight: w.SoilTempFit,
      weightedPoints: Number((w.SoilTempFit * tempFit.score).toFixed(1)),
      shapDelta: Number((w.SoilTempFit * (tempFit.score - 40)).toFixed(1)),
      reasonHi: tempFit.reasonHi,
    },
    {
      key: 'FieldMemory',
      labelHi: 'Plot Field Memory (Inoculum)',
      rawScore: fieldMem.score,
      weight: w.FieldMemory,
      weightedPoints: Number((w.FieldMemory * fieldMem.score).toFixed(1)),
      shapDelta: Number((w.FieldMemory * (fieldMem.score - 40)).toFixed(1)),
      reasonHi: fieldMem.reasonHi,
    },
    {
      key: 'MoistureStress',
      labelHi: 'Moisture & Salinity Stress',
      rawScore: moistStress.score,
      weight: w.MoistureStress,
      weightedPoints: Number((w.MoistureStress * moistStress.score).toFixed(1)),
      shapDelta: Number((w.MoistureStress * (moistStress.score - 40)).toFixed(1)),
      reasonHi: moistStress.reasonHi,
    },
    {
      key: 'StageWeight',
      labelHi: 'Crop Stage Susceptibility',
      rawScore: stageWt.score,
      weight: w.StageWeight,
      weightedPoints: Number((w.StageWeight * stageWt.score).toFixed(1)),
      shapDelta: Number((w.StageWeight * (stageWt.score - 45)).toFixed(1)),
      reasonHi: stageWt.reasonHi,
    },
    {
      key: 'WeatherTrend',
      labelHi: 'Weather & ET0 Trend',
      rawScore: weatherTr.score,
      weight: w.WeatherTrend,
      weightedPoints: Number((w.WeatherTrend * weatherTr.score).toFixed(1)),
      shapDelta: Number((w.WeatherTrend * (weatherTr.score - 40)).toFixed(1)),
      reasonHi: weatherTr.reasonHi,
    },
  ];
  const shap_json = rawFactors.sort((a, b) => b.weightedPoints - a.weightedPoints);

  const topDrivers = shap_json
    .slice(0, 3)
    .map((f) => f.reasonHi)
    .join(' + ');
  const sourceNote = reading.is_virtual_estimate
    ? ' (Virtual Sensor Estimate)'
    : '';
  const explanationHi = `${levelHi} risk (${score}/100)${sourceNote}: Driven by ${topDrivers}.`;

  const dayNamesHi = ['Today', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];
  let runningMoist = reading.soil_moist;
  let runningTemp = reading.soil_temp;

  const forecast_json: ForecastDay[] = forecastWeather.slice(0, 7).map((day, idx) => {
    if (idx > 0) {
      runningMoist = clamp(
        runningMoist - day.et0 * 0.85 + day.rain * 0.7 + (appliedTrichoderma ? 0.3 : 0),
        10,
        45,
      );
      runningTemp = clamp(
        runningTemp * 0.55 + (day.air_temp * 0.88 + 0.8) * 0.45,
        12,
        40,
      );
    }
    const dTempFit = computeSoilTempFit(runningTemp);
    const dMoist = computeMoistureStress(runningMoist, reading.ec, idx > 0 ? 1.8 : recentMoistDropPct);
    const dWeather = computeWeatherTrend(day);

    let dTotal =
      w.SoilTempFit * dTempFit.score +
      w.MoistureStress * dMoist.score +
      w.StageWeight * stageWt.score +
      w.FieldMemory * fieldMem.score +
      w.WeatherTrend * dWeather.score;

    if (appliedTrichoderma) {
      dTotal -= 14 + idx * 0.8;
    }

    const dScore = clamp(Math.round(dTotal), 0, 100);
    const dLevel = mapScoreToLevel(dScore);

    return {
      dayIndex: idx + 1,
      date: day.date,
      dayLabelHi: dayNamesHi[idx] ?? `Day ${idx + 1}`,
      air_temp: Number(day.air_temp.toFixed(1)),
      humidity: Math.round(day.humidity),
      rain: Number(day.rain.toFixed(1)),
      et0: Number(day.et0.toFixed(1)),
      projected_soil_temp: Number(runningTemp.toFixed(1)),
      projected_soil_moist: Number(runningMoist.toFixed(1)),
      score: dScore,
      level: dLevel,
      levelHi: RISK_LEVEL_LABELS_HI[dLevel],
      topReasonHi: dTempFit.score >= dMoist.score ? dTempFit.reasonHi : dMoist.reasonHi,
    };
  });

  return {
    id: `risk-${farm.id}-${Date.now()}`,
    farm_id: farm.id,
    ts: new Date().toISOString(),
    score,
    level,
    levelHi,
    is_virtual_estimate: reading.is_virtual_estimate,
    calibration_notice: PROVISIONAL_CALIBRATION_TARGETS.noticeHi,
    explanationHi,
    actionsHi: buildActionAdvice(
      level,
      cycle.stage,
      reading.soil_moist,
      fieldMem.score,
      appliedTrichoderma,
    ),
    forecast_json,
    shap_json,
  };
}

export function simulateWhatIf(params: {
  farm: Farm;
  cycle: CropCycle;
  history: CropHistory[];
  reading: SensorReading;
  weather: WeatherData;
  forecastWeather: Array<Pick<WeatherData, 'air_temp' | 'humidity' | 'rain' | 'et0'> & { date: string }>;
  input: WhatIfInput;
}): WhatIfResult {
  const baseline = computeRiskAssessment({
    farm: params.farm,
    cycle: params.cycle,
    history: params.history,
    reading: params.reading,
    weather: params.weather,
    forecastWeather: params.forecastWeather,
  });

  const targetMoist =
    params.input.soil_moist !== undefined
      ? params.input.soil_moist
      : params.input.irrigate_lightly
        ? clamp(params.reading.soil_moist + 7.5, 24, 31)
        : params.reading.soil_moist;

  const targetTemp =
    params.input.soil_temp !== undefined
      ? params.input.soil_temp
      : params.input.irrigate_lightly
        ? clamp(params.reading.soil_temp - 1.8, 16, 36)
        : params.reading.soil_temp;

  const simReading: SensorReading = {
    ...params.reading,
    soil_moist: targetMoist,
    soil_temp: targetTemp,
  };

  const simCycle: CropCycle = {
    ...params.cycle,
    stage: params.input.stage ?? params.cycle.stage,
  };

  const simulated = computeRiskAssessment({
    farm: params.farm,
    cycle: simCycle,
    history: params.history,
    reading: simReading,
    weather: params.weather,
    forecastWeather: params.forecastWeather,
    appliedTrichoderma: Boolean(params.input.apply_trichoderma),
  });

  return {
    baseline_score: baseline.score,
    baseline_level: baseline.level,
    simulated_score: simulated.score,
    simulated_level: simulated.level,
    simulated_level_hi: simulated.levelHi,
    delta: simulated.score - baseline.score,
    explanationHi: simulated.explanationHi,
    actionsHi: simulated.actionsHi,
    shap_json: simulated.shap_json,
    baseline_forecast: baseline.forecast_json,
    simulated_forecast: simulated.forecast_json,
  };
}
