import type {
  ActionRecord,
  AlertRecord,
  CropCycle,
  CropHistory,
  Device,
  Farm,
  FeedbackRecord,
  RiskScore,
  SensorReading,
  User,
  WeatherData,
} from '../lib/types';

export interface DatabaseState {
  users: User[];
  farms: Farm[];
  crop_history: CropHistory[];
  crop_cycles: CropCycle[];
  devices: Device[];
  sensor_readings: SensorReading[];
  weather_data: WeatherData[];
  risk_scores: RiskScore[];
  alerts: AlertRecord[];
  actions: ActionRecord[];
  feedback: FeedbackRecord[];
}

export function createInitialSeedState(): DatabaseState {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const users: User[] = [
    { id: 'u-farmer-1', name: 'Ramdev Choudhary', phone: '+91-9829011223', language: 'en', role: 'farmer' },
    { id: 'u-farmer-2', name: 'Hanumanaram Bishnoi', phone: '+91-9829044556', language: 'en', role: 'farmer' },
    { id: 'u-farmer-3', name: 'Manglaram Jat', phone: '+91-9829077889', language: 'en', role: 'farmer' },
    { id: 'u-farmer-4', name: 'Shankarlal Dewasi', phone: '+91-9829099112', language: 'en', role: 'farmer' },
    { id: 'u-farmer-5', name: 'Bhanwarlal Rajpurohit', phone: '+91-9829033445', language: 'en', role: 'farmer' },
    { id: 'u-officer-1', name: 'Dr. Ashok Sharma (KVK Nagaur)', phone: '+91-9414011220', language: 'en', role: 'officer' },
  ];

  const farms: Farm[] = [
    {
      id: 'farm-1',
      user_id: 'u-farmer-1',
      name: 'Ramdev Cumin Plot-A',
      geom: { lat: 26.988, lng: 73.405 },
      soil_type: 'sandy_loam',
      area_ha: 2.5,
      village: 'Khinvsar',
      district: 'Nagaur',
      has_sensor: true,
    },
    {
      id: 'farm-2',
      user_id: 'u-farmer-2',
      name: 'Bishnoi Agri Farm',
      geom: { lat: 27.032, lng: 73.368 },
      soil_type: 'loamy_sand',
      area_ha: 3.1,
      village: 'Panchla Siddha',
      district: 'Nagaur',
      has_sensor: true,
    },
    {
      id: 'farm-3',
      user_id: 'u-farmer-3',
      name: 'Manglaram North Plot',
      geom: { lat: 27.015, lng: 73.442 },
      soil_type: 'sandy_loam',
      area_ha: 1.8,
      village: 'Karnu',
      district: 'Nagaur',
      has_sensor: true,
    },
    {
      id: 'farm-4',
      user_id: 'u-farmer-2',
      name: 'Phalodi Solar Block (Virtual)',
      geom: { lat: 27.131, lng: 72.368 },
      soil_type: 'sandy',
      area_ha: 4.0,
      village: 'Bap',
      district: 'Jodhpur',
      has_sensor: false,
    },
    {
      id: 'farm-5',
      user_id: 'u-farmer-4',
      name: 'Dewasi Cumin Plot-2',
      geom: { lat: 26.641, lng: 72.912 },
      soil_type: 'sandy_loam',
      area_ha: 2.2,
      village: 'Osian',
      district: 'Jodhpur',
      has_sensor: true,
    },
    {
      id: 'farm-6',
      user_id: 'u-farmer-5',
      name: 'Balotra Irrigated Chak',
      geom: { lat: 25.831, lng: 72.243 },
      soil_type: 'loamy_sand',
      area_ha: 2.8,
      village: 'Pachpadra',
      district: 'Barmer',
      has_sensor: true,
    },
    {
      id: 'farm-7',
      user_id: 'u-farmer-4',
      name: 'Bhinmal East Plot (Virtual)',
      geom: { lat: 25.004, lng: 72.265 },
      soil_type: 'clay_loam',
      area_ha: 1.9,
      village: 'Raniwara',
      district: 'Jalore',
      has_sensor: false,
    },
    {
      id: 'farm-8',
      user_id: 'u-farmer-5',
      name: 'Sanchore Healthy Rotation Plot',
      geom: { lat: 24.755, lng: 71.771 },
      soil_type: 'sandy_loam',
      area_ha: 3.4,
      village: 'Chitalwana',
      district: 'Jalore',
      has_sensor: true,
    },
  ];

  const crop_history: CropHistory[] = [
    { id: 'ch-101', farm_id: 'farm-1', season: 'Rabi 2025-26', crop: 'Cumin', wilt_observed: true },
    { id: 'ch-102', farm_id: 'farm-1', season: 'Rabi 2024-25', crop: 'Cumin', wilt_observed: false },
    { id: 'ch-103', farm_id: 'farm-1', season: 'Rabi 2023-24', crop: 'Cumin', wilt_observed: true },
    { id: 'ch-201', farm_id: 'farm-2', season: 'Rabi 2025-26', crop: 'Cumin', wilt_observed: true },
    { id: 'ch-202', farm_id: 'farm-2', season: 'Rabi 2024-25', crop: 'Mustard', wilt_observed: false },
    { id: 'ch-301', farm_id: 'farm-3', season: 'Rabi 2025-26', crop: 'Cumin', wilt_observed: false },
    { id: 'ch-302', farm_id: 'farm-3', season: 'Rabi 2024-25', crop: 'Cumin', wilt_observed: false },
    { id: 'ch-401', farm_id: 'farm-4', season: 'Rabi 2025-26', crop: 'Cumin', wilt_observed: true },
    { id: 'ch-402', farm_id: 'farm-4', season: 'Rabi 2024-25', crop: 'Cumin', wilt_observed: false },
    { id: 'ch-501', farm_id: 'farm-5', season: 'Rabi 2025-26', crop: 'Mustard', wilt_observed: false },
    { id: 'ch-502', farm_id: 'farm-5', season: 'Rabi 2024-25', crop: 'Cumin', wilt_observed: false },
    { id: 'ch-601', farm_id: 'farm-6', season: 'Rabi 2025-26', crop: 'Isabgol', wilt_observed: false },
    { id: 'ch-701', farm_id: 'farm-7', season: 'Rabi 2025-26', crop: 'Mustard', wilt_observed: false },
    { id: 'ch-801', farm_id: 'farm-8', season: 'Rabi 2025-26', crop: 'Wheat', wilt_observed: false },
    { id: 'ch-802', farm_id: 'farm-8', season: 'Rabi 2024-25', crop: 'Mustard', wilt_observed: false },
  ];

  const crop_cycles: CropCycle[] = [
    { id: 'cc-1', farm_id: 'farm-1', variety: 'GC-4', sowing_date: '2026-11-05', stage: 'flowering' },
    { id: 'cc-2', farm_id: 'farm-2', variety: 'RZ-209', sowing_date: '2026-11-08', stage: 'flowering' },
    { id: 'cc-3', farm_id: 'farm-3', variety: 'GC-4', sowing_date: '2026-11-12', stage: 'seedling' },
    { id: 'cc-4', farm_id: 'farm-4', variety: 'RZ-19', sowing_date: '2026-11-10', stage: 'seedling' },
    { id: 'cc-5', farm_id: 'farm-5', variety: 'GC-4', sowing_date: '2026-11-15', stage: 'vegetative' },
    { id: 'cc-6', farm_id: 'farm-6', variety: 'RZ-223', sowing_date: '2026-11-18', stage: 'vegetative' },
    { id: 'cc-7', farm_id: 'farm-7', variety: 'GC-4', sowing_date: '2026-11-14', stage: 'seedling' },
    { id: 'cc-8', farm_id: 'farm-8', variety: 'RZ-209', sowing_date: '2026-11-20', stage: 'maturity' },
  ];

  const devices: Device[] = farms.map((f, idx) => ({
    id: f.has_sensor ? `ESP32-RJ-${101 + idx}` : `VIRTUAL-${f.id}`,
    farm_id: f.id,
    type: f.has_sensor ? 'ESP32-LoRa-SoilNode' : 'Virtual-Twin',
    status: f.has_sensor ? 'active' : 'virtual',
    last_seen: hoursAgo(f.has_sensor ? 0.2 : 1.0),
  }));

  const sensorTargets: Record<string, { moist: number; temp: number; ec: number; bat: number }> = {
    'farm-1': { moist: 17.4, temp: 28.2, ec: 1.7, bat: 88 },
    'farm-2': { moist: 19.6, temp: 27.6, ec: 1.5, bat: 82 },
    'farm-3': { moist: 22.8, temp: 25.4, ec: 1.3, bat: 91 },
    'farm-5': { moist: 26.2, temp: 23.1, ec: 1.2, bat: 79 },
    'farm-6': { moist: 28.4, temp: 21.8, ec: 1.1, bat: 94 },
    'farm-8': { moist: 29.0, temp: 19.5, ec: 1.0, bat: 96 },
  };

  const sensor_readings: SensorReading[] = [];
  for (const farm of farms) {
    if (!farm.has_sensor) continue;
    const base = sensorTargets[farm.id] ?? { moist: 24, temp: 24, ec: 1.2, bat: 85 };
    const dev = devices.find((d) => d.farm_id === farm.id)!;
    for (let i = 7; i >= 0; i--) {
      const trendFactor = farm.id === 'farm-1' || farm.id === 'farm-2' || farm.id === 'farm-3' ? i : 0;
      sensor_readings.push({
        id: `sr-${farm.id}-${i}`,
        device_id: dev.id,
        farm_id: farm.id,
        ts: hoursAgo(i * 6),
        soil_moist: Number((base.moist + trendFactor * 0.65).toFixed(1)),
        soil_temp: Number((base.temp - trendFactor * 0.25).toFixed(1)),
        ec: Number((base.ec + (i % 2) * 0.05).toFixed(2)),
        battery: Math.max(20, base.bat + Math.floor(i / 4)),
        is_virtual_estimate: false,
      });
    }
  }

  const weather_data: WeatherData[] = farms.map((f, idx) => ({
    id: `wd-${f.id}`,
    farm_id: f.id,
    ts: hoursAgo(0.5),
    air_temp: f.id === 'farm-1' || f.id === 'farm-2' || f.id === 'farm-4' ? 30.8 : 26.5 + (idx % 3),
    humidity: f.id === 'farm-1' || f.id === 'farm-2' ? 31 : 42,
    rain: 0,
    et0: f.id === 'farm-1' || f.id === 'farm-4' ? 4.9 : 3.6,
    source: 'simulated-fallback',
  }));

  return {
    users,
    farms,
    crop_history,
    crop_cycles,
    devices,
    sensor_readings,
    weather_data,
    risk_scores: [],
    alerts: [],
    actions: [],
    feedback: [
      {
        id: 'fb-1',
        farm_id: 'farm-2',
        ts: hoursAgo(36),
        disease_observed: false,
        notes: 'Applied Trichoderma soil drenching after warning alert — crop remains healthy.',
      },
    ],
  };
}
