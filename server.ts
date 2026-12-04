import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { simulateWhatIf } from './src/lib/riskEngine';
import { store } from './src/server/db';
import { generateHindiAdvisoryReply, runSecondaryLeafTriage } from './src/server/gemini';

const app = express();
app.use(express.json({ limit: '6mb' }));

const ingestSchema = z.object({
  device_id: z.string().min(1),
  soil_moist: z.number().min(0).max(100),
  soil_temp: z.number().min(-5).max(60),
  ec: z.number().min(0).max(20),
  battery: z.number().min(0).max(100).optional(),
  ts: z.string().optional(),
});

const createFarmSchema = z.object({
  name: z.string().min(2),
  farmer_name: z.string().min(2),
  phone: z.string().optional(),
  village: z.string().min(2),
  district: z.string().min(2),
  soil_type: z.enum(['sandy_loam', 'loamy_sand', 'sandy', 'clay_loam']),
  area_ha: z.number().positive(),
  lat: z.number().min(20).max(33),
  lng: z.number().min(68).max(80),
  has_sensor: z.boolean(),
  variety: z.string().default('GC-4'),
  stage: z.enum(['pre_sowing', 'seedling', 'vegetative', 'flowering', 'maturity']),
  prior_cumin_years: z.number().int().min(0).max(10).default(1),
  past_wilt_observed: z.boolean().default(false),
});

const historySchema = z.object({
  season: z.string().min(2),
  crop: z.string().min(2),
  wilt_observed: z.boolean(),
});

const simulateSchema = z.object({
  soil_moist: z.number().min(5).max(60).optional(),
  soil_temp: z.number().min(10).max(45).optional(),
  stage: z.enum(['pre_sowing', 'seedling', 'vegetative', 'flowering', 'maturity']).optional(),
  irrigate_lightly: z.boolean().optional(),
  apply_trichoderma: z.boolean().optional(),
});

const ackSchema = z.object({
  alert_id: z.string().min(1),
  action_type: z.enum(['trichoderma', 'irrigation_change', 'rotation_planned', 'inspection']).optional(),
});

const feedbackSchema = z.object({
  farm_id: z.string().min(1),
  disease_observed: z.boolean(),
  photo_url: z.string().optional(),
  notes: z.string().optional(),
});

function registerRoutes(prefix: string) {
  app.post(`${prefix}/ingest/reading`, async (req, res) => {
    const parsed = ingestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sensor payload', details: parsed.error.flatten() });
      return;
    }
    const result = await store.ingestReading(parsed.data);
    if (!result) {
      res.status(404).json({ error: `Device ${parsed.data.device_id} is not registered` });
      return;
    }
    res.json(result);
  });

  app.get(`${prefix}/farms`, async (_req, res) => {
    const summaries = await store.getAllFarmSummaries();
    res.json({ farms: summaries });
  });

  app.post(`${prefix}/farms`, async (req, res) => {
    const parsed = createFarmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required farm registration fields', details: parsed.error.flatten() });
      return;
    }
    const created = await store.registerFarm(parsed.data);
    res.status(201).json(created);
  });

  app.post(`${prefix}/farms/:id/history`, async (req, res) => {
    const parsed = historySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid crop history payload' });
      return;
    }
    const result = await store.addCropHistory(req.params.id, parsed.data);
    if (!result) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    res.status(201).json(result);
  });

  app.get(`${prefix}/farms/:id/readings`, async (req, res) => {
    const data = await store.getReadingsForFarm(req.params.id);
    if (!data) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    res.json(data);
  });

  app.get(`${prefix}/farms/:id/risk`, async (req, res) => {
    const summary = await store.getFarmSummary(req.params.id);
    if (!summary) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    res.json(summary.latestRisk);
  });

  app.get(`${prefix}/farms/:id/forecast`, async (req, res) => {
    const summary = await store.getFarmSummary(req.params.id);
    if (!summary) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    res.json({
      farm_id: summary.farm.id,
      is_virtual_estimate: summary.latestRisk.is_virtual_estimate,
      forecast: summary.latestRisk.forecast_json,
    });
  });

  app.post(`${prefix}/farms/:id/simulate`, async (req, res) => {
    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulation parameters' });
      return;
    }
    const summary = await store.getFarmSummary(req.params.id);
    if (!summary) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    const forecastWeather = await store.getForecastWeatherForFarm(summary.farm.id);
    const result = simulateWhatIf({
      farm: summary.farm,
      cycle: summary.cycle,
      history: summary.history,
      reading: summary.latestReading,
      weather: summary.latestWeather,
      forecastWeather,
      input: parsed.data,
    });
    res.json(result);
  });

  app.get(`${prefix}/officer/heatmap`, async (req, res) => {
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const data = await store.getOfficerHeatmap(district);
    res.json(data);
  });

  app.post(`${prefix}/alerts/ack`, async (req, res) => {
    const parsed = ackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert acknowledgement payload' });
      return;
    }
    const result = await store.acknowledgeAlert(parsed.data.alert_id, parsed.data.action_type);
    if (!result) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    res.json(result);
  });

  app.post(`${prefix}/feedback`, async (req, res) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid feedback payload' });
      return;
    }
    const fb = await store.addFeedback(parsed.data);
    if (!fb) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    res.status(201).json(fb);
  });

  app.post(`${prefix}/advisory/chat`, async (req, res) => {
    const farmId = typeof req.body?.farm_id === 'string' ? req.body.farm_id : 'farm-1';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a question' });
      return;
    }
    const summary = await store.getFarmSummary(farmId);
    if (!summary) {
      res.status(404).json({ error: 'Farm not found' });
      return;
    }
    const answer = await generateHindiAdvisoryReply({ question, summary });
    res.json(answer);
  });

  app.post(`${prefix}/vision/triage`, async (req, res) => {
    const farmId = typeof req.body?.farm_id === 'string' ? req.body.farm_id : 'farm-1';
    const summary = await store.getFarmSummary(farmId);
    const result = await runSecondaryLeafTriage({
      imageBase64: typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : undefined,
      mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      farmName: summary?.farm.name ?? 'Selected Cumin Plot',
    });
    res.json(result);
  });

  app.post(`${prefix}/simulator/tick`, async (req, res) => {
    const farmId = typeof req.body?.farm_id === 'string' ? req.body.farm_id : undefined;
    const result = await store.stepDemoSimulation(farmId);
    if (!result) {
      res.status(404).json({ error: 'No active sensor farm found for simulation' });
      return;
    }
    res.json(result);
  });
}

// Register both /api/* (used by frontend PWA) and root Blueprint paths
registerRoutes('/api');
registerRoutes('');

async function startServer() {
  await store.ensureInitialized();

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('vite/dist/client/client.mjs')) {
              return {
                code: code.replace(
                  /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                  'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
                ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TerraSense server running at http://localhost:${PORT}`);
  });
}

startServer();
