import type { WeatherData } from '../lib/types';

export interface OpenMeteoForecastDay {
  date: string;
  air_temp: number;
  humidity: number;
  rain: number;
  et0: number;
}

export interface WeatherFetchResult {
  current: Pick<WeatherData, 'air_temp' | 'humidity' | 'rain' | 'et0' | 'source'>;
  forecast7Days: OpenMeteoForecastDay[];
}

const cache = new Map<string, { expiresAt: number; data: WeatherFetchResult }>();

function buildFallbackWeather(lat: number, lng: number, isHighRiskZone: boolean): WeatherFetchResult {
  const baseTemp = isHighRiskZone ? 30.4 : 26.2 + ((lat + lng) % 3);
  const baseEt0 = isHighRiskZone ? 4.8 : 3.5;
  const baseHumidity = isHighRiskZone ? 32 : 43;

  const forecast7Days: OpenMeteoForecastDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() + i * 86400 * 1000);
    return {
      date: d.toISOString().slice(0, 10),
      air_temp: Number((baseTemp + Math.sin(i * 0.8) * 1.3).toFixed(1)),
      humidity: Math.round(baseHumidity + Math.cos(i) * 4),
      rain: i === 5 && !isHighRiskZone ? 2.4 : 0,
      et0: Number((baseEt0 + (i % 2) * 0.25).toFixed(1)),
    };
  });

  return {
    current: {
      air_temp: forecast7Days[0].air_temp,
      humidity: forecast7Days[0].humidity,
      rain: forecast7Days[0].rain,
      et0: forecast7Days[0].et0,
      source: 'simulated-fallback',
    },
    forecast7Days,
  };
}

export async function fetchOpenMeteoForFarm(
  lat: number,
  lng: number,
  isHighRiskZone = false,
): Promise<WeatherFetchResult> {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)},${isHighRiskZone ? 'hr' : 'nr'}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&daily=temperature_2m_max,relative_humidity_2m_mean,precipitation_sum,et0_fao_evapotranspiration` +
      `&timezone=Asia%2FKolkata&forecast_days=7`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }

    const json = (await resp.json()) as {
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        relative_humidity_2m_mean?: number[];
        precipitation_sum?: number[];
        et0_fao_evapotranspiration?: number[];
      };
    };

    const daily = json.daily;
    if (!daily?.time?.length || !daily.temperature_2m_max?.length) {
      throw new Error('Malformed Open-Meteo response');
    }

    const forecast7Days: OpenMeteoForecastDay[] = daily.time.slice(0, 7).map((date, idx) => ({
      date,
      air_temp: Number((daily.temperature_2m_max?.[idx] ?? 28).toFixed(1)),
      humidity: Math.round(daily.relative_humidity_2m_mean?.[idx] ?? 38),
      rain: Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      et0: Number((daily.et0_fao_evapotranspiration?.[idx] ?? 4.1).toFixed(1)),
    }));

    const result: WeatherFetchResult = {
      current: {
        air_temp: forecast7Days[0].air_temp,
        humidity: forecast7Days[0].humidity,
        rain: forecast7Days[0].rain,
        et0: forecast7Days[0].et0,
        source: 'open-meteo',
      },
      forecast7Days,
    };

    cache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: result });
    return result;
  } catch {
    const fallback = buildFallbackWeather(lat, lng, isHighRiskZone);
    cache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, data: fallback });
    return fallback;
  }
}
