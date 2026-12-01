import 'dotenv/config';
import express from 'express';
import type {Request, Response} from 'express';
import fs from 'fs';
import path from 'path';
import {createInitialSeedState, WINDSOR_CONNECTOR_SCHEMAS} from './src/data/seedData.ts';
import type {
  AdCampaignRow,
  Branch,
  Brand,
  ContentFormat,
  ContentPost,
  ContentStatus,
  DivoAppState,
  GbpBranchMetric,
  ManualWeeklyEntry,
  OrganicAccountMetric,
  OrganicPostMetric,
  Segment,
  SocialNetwork,
  TeamRole,
  WindsorConnectorId,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const PREFERRED_DATA_DIR = path.resolve(process.cwd(), 'data');
let DATA_DIR = PREFERRED_DATA_DIR;
try {
  if (!fs.existsSync(PREFERRED_DATA_DIR)) {
    fs.mkdirSync(PREFERRED_DATA_DIR, {recursive: true});
  }
  fs.accessSync(PREFERRED_DATA_DIR, fs.constants.W_OK);
} catch {
  DATA_DIR = path.resolve('/tmp', 'divo-data');
}
const STORE_PATH = path.resolve(DATA_DIR, 'divo-store.json');

const ALLOWED_CONNECTORS = new Set<WindsorConnectorId>([
  'facebook',
  'google_ads',
  'instagram',
  'facebook_organic',
  'google_my_business',
]);

const ALLOWED_BRANDS = new Set<Brand>(['Divo Trajes', 'Divo Fem']);
const ALLOWED_BRANCHES = new Set<Branch>([
  'Ruta 20',
  '9 de Julio',
  'San Vicente',
  'Recta Martinolli',
  'Villa María',
]);
const ALLOWED_SEGMENTS = new Set<Segment>([
  'Novios',
  'Quinceañeras',
  'Egresados',
  'Eventos',
]);
const ALLOWED_NETWORKS = new Set<SocialNetwork>([
  'Instagram',
  'Facebook',
  'TikTok',
  'WhatsApp Estados',
  'Google Business',
]);
const ALLOWED_FORMATS = new Set<ContentFormat>([
  'Reel',
  'Carrusel',
  'Historia',
  'Post',
]);
const ALLOWED_STATUSES = new Set<ContentStatus>([
  'Idea',
  'En diseño',
  'Para aprobar',
  'Aprobado',
  'Publicado',
]);
const ALLOWED_ROLES = new Set<TeamRole>([
  'Dirección de Marketing',
  'Community Manager',
  'Asesora en Línea',
]);

function ensureDataDir(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Ruta de almacenamiento inválida');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
}

function loadStore(): DivoAppState {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialSeedState();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as DivoAppState;
    if (!parsed || !Array.isArray(parsed.posts) || !Array.isArray(parsed.campaigns)) {
      const initial = createInitialSeedState();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    return parsed;
  } catch {
    const initial = createInitialSeedState();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

let appState: DivoAppState = loadStore();
const sseClients = new Set<Response>();

function saveStoreAndBroadcast(reason: string): void {
  ensureDataDir();
  appState.lastModifiedAt = new Date().toISOString();
  const tmpPath = path.resolve(DATA_DIR, `divo-store.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Ruta temporal inválida');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(appState, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);

  const payload = JSON.stringify({
    type: 'state-updated',
    reason,
    lastModifiedAt: appState.lastModifiedAt,
  });
  for (const client of sseClients) {
    client.write(`data: ${payload}\n\n`);
  }
}

function inferBrand(text: string): Brand {
  const lower = text.toLowerCase();
  if (
    lower.includes('fem') ||
    lower.includes('vestido') ||
    lower.includes('15') ||
    lower.includes('quince') ||
    lower.includes('gala') ||
    lower.includes('fiesta')
  ) {
    return 'Divo Fem';
  }
  return 'Divo Trajes';
}

function inferSegment(text: string): Segment {
  const lower = text.toLowerCase();
  if (lower.includes('novio') || lower.includes('padrino') || lower.includes('casamiento')) {
    return 'Novios';
  }
  if (lower.includes('15') || lower.includes('quince')) {
    return 'Quinceañeras';
  }
  if (lower.includes('egresad') || lower.includes('colaci') || lower.includes('colegio')) {
    return 'Egresados';
  }
  return 'Eventos';
}

function inferBranch(text: string, brand: Brand): Branch {
  const lower = text.toLowerCase();
  if (lower.includes('ruta 20') || lower.includes('fuerza aérea') || lower.includes('fuerza aerea')) {
    return 'Ruta 20';
  }
  if (lower.includes('san vicente')) return 'San Vicente';
  if (lower.includes('martinoll') || lower.includes('belgrano')) return 'Recta Martinolli';
  if (lower.includes('villa mar') || lower.includes('vm')) return 'Villa María';
  if (lower.includes('9 de julio') || lower.includes('centro')) return '9 de Julio';
  return brand === 'Divo Fem' ? '9 de Julio' : '9 de Julio';
}

function toNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = Number(val.replace(/,/g, '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function safeString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeSafeUrl(val: unknown): string {
  const str = safeString(val, 500);
  if (!str) return '';
  try {
    const u = new URL(str);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

async function fetchWindsorEndpoint(
  connector: WindsorConnectorId,
  apiKey: string,
  fields?: string[],
  datePreset = 'last_30d',
  isFieldsMetadata = false
): Promise<{ok: boolean; status: number; data: unknown; error?: string}> {
  const pathSuffix = isFieldsMetadata ? `/${connector}/fields` : `/${connector}`;
  const url = new URL(pathSuffix, 'https://connectors.windsor.ai');
  url.searchParams.set('api_key', apiKey);
  if (!isFieldsMetadata) {
    url.searchParams.set('date_preset', datePreset);
    if (fields && fields.length > 0) {
      url.searchParams.set('fields', fields.join(','));
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(url.toString(), {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });
    const text = await resp.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {raw: text.slice(0, 500)};
    }
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        data: parsed,
        error:
          (parsed && typeof parsed === 'object' && 'error' in parsed
            ? String((parsed as {error: unknown}).error)
            : null) || `Windsor.ai respondió HTTP ${resp.status}`,
      };
    }
    return {ok: true, status: resp.status, data: parsed};
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      error: err instanceof Error ? err.message : 'Error de red consultando Windsor.ai',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({limit: '5mb'}));

  // Shared state read
  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(appState);
  });

  // SSE stream for real-time team sync
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({type: 'connected', lastModifiedAt: appState.lastModifiedAt})}\n\n`);

    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // Create content post
  app.post('/api/posts', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const fecha = safeString(body.fecha, 20);
    const marca = body.marca as Brand;
    const red = body.red as SocialNetwork;
    const formato = body.formato as ContentFormat;
    const segmento = body.segmento as Segment;
    const titulo = safeString(body.titulo, 160);
    const copy = safeString(body.copy, 2200);
    const linkPieza = sanitizeSafeUrl(body.linkPieza);
    const responsable = body.responsable as TeamRole;
    const estado = (body.estado as ContentStatus) || 'Idea';

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      !ALLOWED_BRANDS.has(marca) ||
      !ALLOWED_NETWORKS.has(red) ||
      !ALLOWED_FORMATS.has(formato) ||
      !ALLOWED_SEGMENTS.has(segmento) ||
      !ALLOWED_ROLES.has(responsable) ||
      !ALLOWED_STATUSES.has(estado) ||
      !titulo
    ) {
      res.status(400).json({error: 'Datos de publicación incompletos o inválidos.'});
      return;
    }

    const newPost: ContentPost = {
      id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fecha,
      marca,
      red,
      formato,
      segmento,
      titulo,
      copy,
      linkPieza,
      responsable,
      estado,
      linkedMediaId: safeString(body.linkedMediaId, 120) || undefined,
      updatedAt: new Date().toISOString(),
      updatedBy: responsable,
    };

    appState.posts = [newPost, ...appState.posts];
    saveStoreAndBroadcast('post-created');
    res.status(201).json(newPost);
  });

  // Update content post (or drag/move Kanban column)
  app.patch('/api/posts/:id', (req: Request, res: Response) => {
    const id = safeString(req.params.id, 80);
    const idx = appState.posts.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({error: 'Publicación no encontrada.'});
      return;
    }

    const existing = appState.posts[idx];
    const body = req.body as Record<string, unknown>;

    const next: ContentPost = {...existing};
    if (body.fecha !== undefined) {
      const f = safeString(body.fecha, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) {
        res.status(400).json({error: 'Fecha inválida.'});
        return;
      }
      next.fecha = f;
    }
    if (body.marca !== undefined) {
      if (!ALLOWED_BRANDS.has(body.marca as Brand)) {
        res.status(400).json({error: 'Marca inválida.'});
        return;
      }
      next.marca = body.marca as Brand;
    }
    if (body.red !== undefined) {
      if (!ALLOWED_NETWORKS.has(body.red as SocialNetwork)) {
        res.status(400).json({error: 'Red social inválida.'});
        return;
      }
      next.red = body.red as SocialNetwork;
    }
    if (body.formato !== undefined) {
      if (!ALLOWED_FORMATS.has(body.formato as ContentFormat)) {
        res.status(400).json({error: 'Formato inválido.'});
        return;
      }
      next.formato = body.formato as ContentFormat;
    }
    if (body.segmento !== undefined) {
      if (!ALLOWED_SEGMENTS.has(body.segmento as Segment)) {
        res.status(400).json({error: 'Segmento inválido.'});
        return;
      }
      next.segmento = body.segmento as Segment;
    }
    if (body.estado !== undefined) {
      if (!ALLOWED_STATUSES.has(body.estado as ContentStatus)) {
        res.status(400).json({error: 'Estado inválido.'});
        return;
      }
      next.estado = body.estado as ContentStatus;
    }
    if (body.responsable !== undefined) {
      if (!ALLOWED_ROLES.has(body.responsable as TeamRole)) {
        res.status(400).json({error: 'Responsable inválido.'});
        return;
      }
      next.responsable = body.responsable as TeamRole;
    }
    if (body.titulo !== undefined) {
      const t = safeString(body.titulo, 160);
      if (!t) {
        res.status(400).json({error: 'El título es obligatorio.'});
        return;
      }
      next.titulo = t;
    }
    if (body.copy !== undefined) next.copy = safeString(body.copy, 2200);
    if (body.linkPieza !== undefined) next.linkPieza = sanitizeSafeUrl(body.linkPieza);
    if (body.linkedMediaId !== undefined) {
      next.linkedMediaId = safeString(body.linkedMediaId, 120) || undefined;
    }
    next.updatedBy =
      body.updatedBy && ALLOWED_ROLES.has(body.updatedBy as TeamRole)
        ? (body.updatedBy as TeamRole)
        : next.responsable;
    next.updatedAt = new Date().toISOString();

    appState.posts[idx] = next;
    saveStoreAndBroadcast('post-updated');
    res.json(next);
  });

  app.delete('/api/posts/:id', (req: Request, res: Response) => {
    const id = safeString(req.params.id, 80);
    const before = appState.posts.length;
    appState.posts = appState.posts.filter((p) => p.id !== id);
    if (appState.posts.length === before) {
      res.status(404).json({error: 'Publicación no encontrada.'});
      return;
    }
    saveStoreAndBroadcast('post-deleted');
    res.json({ok: true});
  });

  // Manual weekly Owl CRM + Billing entries
  app.post('/api/manual-entries', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const weekStart = safeString(body.weekStart, 20);
    const branch = body.branch as Branch;
    const brand = body.brand as Brand;
    const notasDePedido = Math.max(0, Math.round(toNumber(body.notasDePedido)));
    const facturacionArs = Math.max(0, Math.round(toNumber(body.facturacionArs)));
    const citasAgendadas = Math.max(0, Math.round(toNumber(body.citasAgendadas)));
    const loadedBy = safeString(body.loadedBy, 80) || 'Dirección de Marketing';
    const notes = safeString(body.notes, 300);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(weekStart) ||
      !ALLOWED_BRANCHES.has(branch) ||
      !ALLOWED_BRANDS.has(brand)
    ) {
      res.status(400).json({error: 'Semana, sucursal o marca inválida.'});
      return;
    }

    const entry: ManualWeeklyEntry = {
      id: `man-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      weekStart,
      branch,
      brand,
      notasDePedido,
      facturacionArs,
      citasAgendadas,
      loadedBy,
      notes: notes || undefined,
      updatedAt: new Date().toISOString(),
      origin: 'manual_owl',
    };

    appState.manualEntries = [entry, ...appState.manualEntries];
    appState.sources.manual_owl = {
      id: 'manual_owl',
      label: 'CRM Owl & Facturación',
      origin: 'manual_owl',
      lastUpdatedAt: entry.updatedAt,
      recordCount: appState.manualEntries.length,
    };
    saveStoreAndBroadcast('manual-entry-created');
    res.status(201).json(entry);
  });

  app.delete('/api/manual-entries/:id', (req: Request, res: Response) => {
    const id = safeString(req.params.id, 80);
    const before = appState.manualEntries.length;
    appState.manualEntries = appState.manualEntries.filter((e) => e.id !== id);
    if (appState.manualEntries.length === before) {
      res.status(404).json({error: 'Registro semanal no encontrado.'});
      return;
    }
    appState.sources.manual_owl = {
      ...appState.sources.manual_owl,
      lastUpdatedAt: new Date().toISOString(),
      recordCount: appState.manualEntries.length,
    };
    saveStoreAndBroadcast('manual-entry-deleted');
    res.json({ok: true});
  });

  // Update commercial goals
  app.patch('/api/goals', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const monthlyOrdersTarget = Math.max(1, Math.round(toNumber(body.monthlyOrdersTarget)));
    const avgTicketTargetArs = Math.max(1000, Math.round(toNumber(body.avgTicketTargetArs)));
    appState.commercialGoals = {monthlyOrdersTarget, avgTicketTargetArs};
    saveStoreAndBroadcast('goals-updated');
    res.json(appState.commercialGoals);
  });

  // Import CSV / Excel rows for Meta Ads or Google Ads
  app.post('/api/import-ads', (req: Request, res: Response) => {
    const body = req.body as {
      channel?: 'meta_ads' | 'google_ads';
      fileName?: string;
      rows?: Array<{
        date: string;
        campaignName: string;
        accountName?: string;
        brand: Brand;
        segment: Segment;
        branch: Branch;
        spend: number;
        impressions: number;
        reach: number;
        clicks: number;
        leads: number;
      }>;
    };

    if (
      (body.channel !== 'meta_ads' && body.channel !== 'google_ads') ||
      !Array.isArray(body.rows) ||
      body.rows.length === 0 ||
      body.rows.length > 5000
    ) {
      res.status(400).json({error: 'Formato de importación inválido o archivo vacío.'});
      return;
    }

    const channel = body.channel;
    const fileName = safeString(body.fileName, 160) || `${channel}.csv`;
    const now = new Date().toISOString();

    const imported: AdCampaignRow[] = body.rows.map((r, i) => ({
      id: `csv-${channel}-${Date.now()}-${i}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(safeString(r.date, 20))
        ? safeString(r.date, 20)
        : now.slice(0, 10),
      channel,
      campaignName: safeString(r.campaignName, 180) || 'Campaña sin nombre',
      accountName: safeString(r.accountName, 120) || (channel === 'meta_ads' ? 'Meta Ads Export' : 'Google Ads Export'),
      brand: ALLOWED_BRANDS.has(r.brand) ? r.brand : inferBrand(r.campaignName || ''),
      segment: ALLOWED_SEGMENTS.has(r.segment) ? r.segment : inferSegment(r.campaignName || ''),
      branch: ALLOWED_BRANCHES.has(r.branch)
        ? r.branch
        : inferBranch(r.campaignName || '', ALLOWED_BRANDS.has(r.brand) ? r.brand : 'Divo Trajes'),
      spend: Math.max(0, toNumber(r.spend)),
      impressions: Math.max(0, Math.round(toNumber(r.impressions))),
      reach: Math.max(0, Math.round(toNumber(r.reach || r.impressions))),
      clicks: Math.max(0, Math.round(toNumber(r.clicks))),
      leads: Math.max(0, Math.round(toNumber(r.leads))),
      origin: 'csv_excel',
      sourceLabel: `CSV/Excel · ${fileName}`,
    }));

    // Keep other channel rows (and remove prior example/csv rows for this channel)
    const remaining = appState.campaigns.filter((c) => c.channel !== channel);
    appState.campaigns = [...imported, ...remaining];

    const sourceId = channel === 'meta_ads' ? 'facebook' : 'google_ads';
    appState.sources[sourceId] = {
      id: sourceId,
      label: channel === 'meta_ads' ? 'Meta Ads (WhatsApp)' : 'Google Ads',
      origin: 'csv_excel',
      lastUpdatedAt: now,
      recordCount: imported.length,
      fileName,
    };

    saveStoreAndBroadcast(`imported-${channel}`);
    res.json({ok: true, importedCount: imported.length, source: appState.sources[sourceId]});
  });

  // Restore example seed data if user wants to reset
  app.post('/api/reset-examples', (_req: Request, res: Response) => {
    const seed = createInitialSeedState();
    appState = {
      ...seed,
      posts: appState.posts, // Keep team content calendar intact
      manualEntries: appState.manualEntries, // Keep team CRM Owl weekly logs intact
    };
    saveStoreAndBroadcast('reset-examples');
    res.json({ok: true});
  });

  // Windsor.ai: Inspect live fields schema before querying metrics
  app.get('/api/windsor/fields', async (req: Request, res: Response) => {
    const connector = safeString(req.query.connector, 40) as WindsorConnectorId;
    if (!ALLOWED_CONNECTORS.has(connector)) {
      res.status(400).json({error: 'Conector Windsor.ai no permitido.'});
      return;
    }

    const headerKey = safeString(req.headers['x-windsor-api-key'], 256);
    const apiKey = headerKey || process.env.WINDSOR_API_KEY || '';
    if (!apiKey) {
      res.status(401).json({
        error: 'Falta la API key de Windsor.ai. Ingresá tu credencial para inspeccionar los campos en vivo.',
        verifiedSchema: WINDSOR_CONNECTOR_SCHEMAS[connector],
      });
      return;
    }

    const result = await fetchWindsorEndpoint(connector, apiKey, undefined, 'last_7d', true);
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        verifiedSchema: WINDSOR_CONNECTOR_SCHEMAS[connector],
      });
      return;
    }

    // Extract field names whether Windsor returns array or {data: [...]} or object map
    let discoveredFields: string[] = [];
    if (Array.isArray(result.data)) {
      discoveredFields = result.data
        .map((item) =>
          typeof item === 'string'
            ? item
            : item && typeof item === 'object' && 'name' in item
              ? String((item as {name: unknown}).name)
              : item && typeof item === 'object' && 'field' in item
                ? String((item as {field: unknown}).field)
                : ''
        )
        .filter(Boolean);
    } else if (result.data && typeof result.data === 'object') {
      const obj = result.data as Record<string, unknown>;
      if (Array.isArray(obj.fields)) {
        discoveredFields = obj.fields.map(String);
      } else if (Array.isArray(obj.data)) {
        discoveredFields = obj.data.map((item) =>
          typeof item === 'string'
            ? item
            : item && typeof item === 'object' && 'name' in item
              ? String((item as {name: unknown}).name)
              : ''
        ).filter(Boolean);
      } else {
        discoveredFields = Object.keys(obj);
      }
    }

    if (appState.sources[connector]) {
      appState.sources[connector].inspectedFields = discoveredFields.slice(0, 120);
      saveStoreAndBroadcast(`inspected-${connector}`);
    }

    res.json({
      connector,
      discoveredFields,
      verifiedSchema: WINDSOR_CONNECTOR_SCHEMAS[connector],
      rawSample: Array.isArray(result.data) ? result.data.slice(0, 10) : result.data,
    });
  });

  // Windsor.ai: Live sync for one or all connectors
  app.post('/api/windsor/sync', async (req: Request, res: Response) => {
    const body = req.body as {
      connectors?: WindsorConnectorId[];
      datePreset?: string;
    };
    const headerKey = safeString(req.headers['x-windsor-api-key'], 256);
    const apiKey = headerKey || process.env.WINDSOR_API_KEY || '';
    if (!apiKey) {
      res.status(401).json({
        error: 'Necesitás ingresar tu API key de Windsor.ai para leer los datos en vivo.',
      });
      return;
    }

    const requested =
      Array.isArray(body.connectors) && body.connectors.length > 0
        ? body.connectors.filter((c) => ALLOWED_CONNECTORS.has(c))
        : (Array.from(ALLOWED_CONNECTORS) as WindsorConnectorId[]);

    const allowedPresets = new Set(['last_7d', 'last_30d', 'last_90d', 'this_month', 'last_month']);
    const datePreset =
      body.datePreset && allowedPresets.has(body.datePreset) ? body.datePreset : 'last_30d';

    const now = new Date().toISOString();
    const results: Record<string, {ok: boolean; count: number; error?: string; fieldsUsed?: string[]}> = {};

    for (const connector of requested) {
      // First inspect available fields when possible to avoid requesting unsupported fields
      const schema = WINDSOR_CONNECTOR_SCHEMAS[connector];
      let fieldsToQuery = [...schema.verifiedFields];

      const fieldsInspect = await fetchWindsorEndpoint(connector, apiKey, undefined, datePreset, true);
      if (fieldsInspect.ok && fieldsInspect.data) {
        let availableSet: Set<string> | null = null;
        if (Array.isArray(fieldsInspect.data)) {
          const names = fieldsInspect.data
            .map((item) =>
              typeof item === 'string'
                ? item
                : item && typeof item === 'object' && 'name' in item
                  ? String((item as {name: unknown}).name)
                  : ''
            )
            .filter(Boolean);
          if (names.length > 0) availableSet = new Set(names);
        }
        if (availableSet) {
          const intersected = fieldsToQuery.filter((f) => availableSet!.has(f));
          if (intersected.length >= 3) {
            fieldsToQuery = intersected;
          }
          appState.sources[connector].inspectedFields = Array.from(availableSet).slice(0, 120);
        }
      }

      const dataRes = await fetchWindsorEndpoint(connector, apiKey, fieldsToQuery, datePreset, false);
      if (!dataRes.ok) {
        results[connector] = {ok: false, count: 0, error: dataRes.error};
        appState.sources[connector] = {
          ...appState.sources[connector],
          error: dataRes.error,
        };
        continue;
      }

      const rawRows: Array<Record<string, unknown>> = Array.isArray(dataRes.data)
        ? (dataRes.data as Array<Record<string, unknown>>)
        : dataRes.data &&
            typeof dataRes.data === 'object' &&
            Array.isArray((dataRes.data as {data?: unknown}).data)
          ? ((dataRes.data as {data: Array<Record<string, unknown>>}).data)
          : [];

      if (connector === 'facebook' || connector === 'google_ads') {
        const channel = connector === 'facebook' ? 'meta_ads' : 'google_ads';
        const mapped: AdCampaignRow[] = rawRows.map((row, idx) => {
          const campaignName =
            safeString(row.campaign_name, 180) ||
            safeString(row.campaign, 180) ||
            'Campaña sin nombre';
          const accountName = safeString(row.account_name, 120) || connector;
          const brand = inferBrand(`${accountName} ${campaignName}`);
          const segment = inferSegment(campaignName);
          const branch = inferBranch(campaignName, brand);
          const leads =
            connector === 'facebook'
              ? Math.round(
                  toNumber(
                    row.actions_onsite_conversion_total_messaging_connection ||
                      row.actions_onsite_conversion_messaging_conversation_started_7d ||
                      row.conversions
                  )
                )
              : Math.round(toNumber(row.conversions));

          return {
            id: `w-${connector}-${Date.now()}-${idx}`,
            date: safeString(row.date, 20) || now.slice(0, 10),
            channel,
            campaignName,
            accountName,
            brand,
            segment,
            branch,
            spend: toNumber(row.spend),
            impressions: Math.round(toNumber(row.impressions)),
            reach: Math.round(toNumber(row.reach || row.impressions)),
            clicks: Math.round(toNumber(row.clicks)),
            leads,
            origin: 'windsor_live',
            sourceLabel: `En vivo · Windsor.ai (${connector})`,
          };
        });

        if (mapped.length > 0) {
          const others = appState.campaigns.filter((c) => c.channel !== channel);
          appState.campaigns = [...mapped, ...others];
        }
        appState.sources[connector] = {
          ...appState.sources[connector],
          origin: 'windsor_live',
          lastUpdatedAt: now,
          recordCount: mapped.length,
          error: undefined,
        };
        results[connector] = {ok: true, count: mapped.length, fieldsUsed: fieldsToQuery};
      } else if (connector === 'instagram' || connector === 'facebook_organic') {
        const network = connector === 'instagram' ? 'Instagram' : 'Facebook';
        const accMap = new Map<string, OrganicAccountMetric>();
        const postList: OrganicPostMetric[] = [];

        rawRows.forEach((row, idx) => {
          const accountName =
            safeString(row.username, 100) ||
            safeString(row.page_name, 100) ||
            safeString(row.account_name, 100) ||
            network;
          const brand = inferBrand(accountName);
          const accKey = `${network}-${accountName}`;
          const prevAcc = accMap.get(accKey);
          const followers = Math.round(toNumber(row.followers_count || row.page_fans));
          const reach = Math.round(toNumber(row.reach || row.page_impressions_unique || row.media_reach));
          const interactions = Math.round(
            toNumber(row.page_engaged_users) +
              toNumber(row.media_like_count || row.post_reactions) +
              toNumber(row.media_comments_count || row.post_comments) +
              toNumber(row.media_saved) +
              toNumber(row.media_shares || row.post_shares)
          );
          const profileViews = Math.round(toNumber(row.profile_views || row.views));

          accMap.set(accKey, {
            id: `w-acc-${accKey}`,
            brand,
            network,
            accountHandle: accountName,
            followers: Math.max(prevAcc?.followers || 0, followers),
            reach: (prevAcc?.reach || 0) + reach,
            interactions: (prevAcc?.interactions || 0) + interactions,
            profileViews: (prevAcc?.profileViews || 0) + profileViews,
            origin: 'windsor_live',
            updatedAt: now,
          });

          const mediaId = safeString(row.media_id || row.post_id, 120);
          if (mediaId) {
            postList.push({
              id: `w-post-${connector}-${idx}`,
              brand,
              network,
              mediaId,
              permalink: sanitizeSafeUrl(row.media_permalink || row.post_permalink),
              mediaType: safeString(row.media_type, 40) || 'POST',
              caption: safeString(row.caption || row.post_message, 300) || 'Publicación orgánica',
              publishedDate:
                safeString(row.timestamp, 20).slice(0, 10) ||
                safeString(row.date, 20) ||
                now.slice(0, 10),
              reach: Math.round(toNumber(row.media_reach || row.post_impressions_unique)),
              likes: Math.round(toNumber(row.media_like_count || row.post_reactions)),
              comments: Math.round(toNumber(row.media_comments_count || row.post_comments)),
              saved: Math.round(toNumber(row.media_saved)),
              shares: Math.round(toNumber(row.media_shares || row.post_shares)),
              origin: 'windsor_live',
            });
          }
        });

        if (accMap.size > 0) {
          const otherAccs = appState.organicAccounts.filter((a) => a.network !== network);
          appState.organicAccounts = [...Array.from(accMap.values()), ...otherAccs];
        }
        if (postList.length > 0) {
          const otherPosts = appState.organicPosts.filter((p) => p.network !== network);
          appState.organicPosts = [...postList.slice(0, 30), ...otherPosts];
        }
        appState.sources[connector] = {
          ...appState.sources[connector],
          origin: 'windsor_live',
          lastUpdatedAt: now,
          recordCount: rawRows.length,
          error: undefined,
        };
        results[connector] = {ok: true, count: rawRows.length, fieldsUsed: fieldsToQuery};
      } else if (connector === 'google_my_business') {
        const gbpMap = new Map<Branch, GbpBranchMetric>();
        rawRows.forEach((row) => {
          const locName = safeString(row.location_name || row.account_name, 140) || 'Sucursal Córdoba';
          const branch = inferBranch(locName, 'Divo Trajes');
          const prev = gbpMap.get(branch);
          const rating = toNumber(row.review_average_rating);
          const totalReviews = Math.round(toNumber(row.review_total_count));
          const newReviews30d = Math.round(toNumber(row.review_count));
          const comment = safeString(row.review_comment, 260);

          gbpMap.set(branch, {
            branch,
            locationName: locName,
            rating: rating > 0 ? Number(rating.toFixed(1)) : prev?.rating || 0,
            totalReviews: Math.max(prev?.totalReviews || 0, totalReviews),
            newReviews30d: (prev?.newReviews30d || 0) + newReviews30d,
            viewsMaps: (prev?.viewsMaps || 0) + Math.round(toNumber(row.views_maps)),
            viewsSearch: (prev?.viewsSearch || 0) + Math.round(toNumber(row.views_search)),
            actionsPhone: (prev?.actionsPhone || 0) + Math.round(toNumber(row.actions_phone)),
            actionsDirections:
              (prev?.actionsDirections || 0) + Math.round(toNumber(row.actions_driving_directions)),
            actionsWebsite: (prev?.actionsWebsite || 0) + Math.round(toNumber(row.actions_website)),
            latestReviewComment: comment || prev?.latestReviewComment,
            origin: 'windsor_live',
            updatedAt: now,
          });
        });

        if (gbpMap.size > 0) {
          appState.gbpBranches = Array.from(gbpMap.values());
        }
        appState.sources[connector] = {
          ...appState.sources[connector],
          origin: 'windsor_live',
          lastUpdatedAt: now,
          recordCount: rawRows.length,
          error: undefined,
        };
        results[connector] = {ok: true, count: rawRows.length, fieldsUsed: fieldsToQuery};
      }
    }

    saveStoreAndBroadcast('windsor-sync');
    res.json({ok: true, results, lastModifiedAt: appState.lastModifiedAt});
  });

  // Master Metrics MCP client (strictly pinned to https://api.mastermetrics.com/api/v2/mcp)
  const MASTERMETRICS_MCP_URL = 'https://api.mastermetrics.com/api/v2/mcp';

  async function callMasterMetricsRpc(
    token: string,
    method: string,
    params: Record<string, unknown>,
    sessionId?: string | null,
    isNotification = false,
    authMode: 'bearer' | 'x-api-key' = 'bearer'
  ): Promise<{
    ok: boolean;
    status: number;
    sessionId?: string | null;
    result?: unknown;
    error?: string;
  }> {
    const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      };
      if (authMode === 'x-api-key') {
        headers['x-api-key'] = cleanToken;
      } else {
        headers.Authorization = `Bearer ${cleanToken}`;
      }
      if (sessionId) {
        headers['mcp-session-id'] = sessionId;
      }

      const rpcPayload = isNotification
        ? {jsonrpc: '2.0', method, params}
        : {jsonrpc: '2.0', id: Date.now(), method, params};

      const resp = await fetch(MASTERMETRICS_MCP_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(rpcPayload),
        signal: controller.signal,
      });

      const nextSessionId = resp.headers.get('mcp-session-id') || sessionId || null;
      const text = await resp.text();

      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          sessionId: nextSessionId,
          error:
            resp.status === 401 || resp.status === 403
              ? 'Token de Master Metrics inválido o vencido. Revisá tu credencial en Master Metrics.'
              : `Master Metrics respondió HTTP ${resp.status}: ${text.slice(0, 200)}`,
        };
      }

      if (isNotification || !text.trim()) {
        return {ok: true, status: resp.status, sessionId: nextSessionId, result: null};
      }

      // Parse either plain JSON or SSE "data: {...}" lines safely
      let parsed: Record<string, unknown> | null = null;
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') || text.startsWith('event:') || text.startsWith('data:')) {
        const dataLines = text
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .filter(Boolean);
        for (let i = dataLines.length - 1; i >= 0; i--) {
          try {
            const candidate = JSON.parse(dataLines[i]) as Record<string, unknown>;
            if (candidate && ('result' in candidate || 'error' in candidate)) {
              parsed = candidate;
              break;
            }
          } catch {
            // continue scanning
          }
        }
      } else {
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return {
            ok: false,
            status: 502,
            sessionId: nextSessionId,
            error: `Master Metrics devolvió una respuesta que no es JSON (HTTP ${resp.status}): "${text.slice(0, 140)}"`,
          };
        }
      }

      if (!parsed) {
        return {
          ok: false,
          status: 502,
          sessionId: nextSessionId,
          error: `No se pudo interpretar la respuesta de Master Metrics (HTTP ${resp.status}).`,
        };
      }

      if (parsed.error && typeof parsed.error === 'object') {
        const errObj = parsed.error as {message?: string};
        return {
          ok: false,
          status: 400,
          sessionId: nextSessionId,
          error: errObj.message || 'Error en llamada MCP de Master Metrics.',
        };
      }

      return {
        ok: true,
        status: resp.status,
        sessionId: nextSessionId,
        result: parsed.result,
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        error: err instanceof Error ? err.message : 'Error conectando con Master Metrics.',
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function initMasterMetricsSession(token: string) {
    let authMode: 'bearer' | 'x-api-key' = 'bearer';
    let init = await callMasterMetricsRpc(
      token,
      'initialize',
      {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: {name: 'divo-marketing-hub', version: '1.0.0'},
      },
      null,
      false,
      authMode
    );

    if (!init.ok && (init.status === 401 || init.status === 403)) {
      const retryApiKey = await callMasterMetricsRpc(
        token,
        'initialize',
        {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: {name: 'divo-marketing-hub', version: '1.0.0'},
        },
        null,
        false,
        'x-api-key'
      );
      if (retryApiKey.ok) {
        init = retryApiKey;
        authMode = 'x-api-key';
      }
    }

    if (!init.ok) return {ok: false as const, status: init.status, error: init.error};

    if (init.sessionId) {
      await callMasterMetricsRpc(
        token,
        'notifications/initialized',
        {},
        init.sessionId,
        true,
        authMode
      ).catch(() => null);
    }

    const toolsRes = await callMasterMetricsRpc(
      token,
      'tools/list',
      {},
      init.sessionId,
      false,
      authMode
    );
    if (!toolsRes.ok) {
      return {ok: false as const, status: toolsRes.status, error: toolsRes.error};
    }

    const resultObj = (toolsRes.result || {}) as {
      tools?: Array<{name: string; description?: string; inputSchema?: Record<string, unknown>}>;
    };
    return {
      ok: true as const,
      sessionId: init.sessionId || null,
      authMode,
      tools: Array.isArray(resultObj.tools) ? resultObj.tools : [],
    };
  }

  function extractRowsFromMcpResult(result: unknown): Array<Record<string, unknown>> {
    if (!result || typeof result !== 'object') return [];
    const r = result as {
      structuredContent?: unknown;
      content?: Array<{type?: string; text?: string}>;
    };

    const tryExtractArray = (val: unknown): Array<Record<string, unknown>> => {
      if (Array.isArray(val)) {
        return val.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
      }
      if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        for (const key of ['data', 'rows', 'results', 'items', 'campaigns', 'records', 'accounts']) {
          if (Array.isArray(obj[key])) {
            return (obj[key] as unknown[]).filter(
              (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
            );
          }
        }
      }
      return [];
    };

    if (r.structuredContent) {
      const fromStructured = tryExtractArray(r.structuredContent);
      if (fromStructured.length > 0) return fromStructured;
    }

    if (Array.isArray(r.content)) {
      for (const block of r.content) {
        if (block && typeof block.text === 'string') {
          try {
            const parsed = JSON.parse(block.text);
            const arr = tryExtractArray(parsed);
            if (arr.length > 0) return arr;
          } catch {
            // plain text content, not JSON
          }
        }
      }
    }
    return [];
  }

  // Master Metrics: Inspect live tools and schemas before querying metrics
  app.post('/api/mastermetrics/inspect', async (req: Request, res: Response) => {
    const headerToken = safeString(req.headers['x-mastermetrics-token'], 512);
    const token = headerToken || process.env.MASTERMETRICS_API_KEY || '';
    if (!token) {
      res.status(401).json({
        error: 'Ingresá tu API Key / Token Bearer de Master Metrics para inspeccionar el conector.',
      });
      return;
    }

    const session = await initMasterMetricsSession(token);
    if (!session.ok) {
      res.status(session.status || 502).json({error: session.error});
      return;
    }

    res.json({
      ok: true,
      endpoint: MASTERMETRICS_MCP_URL,
      toolsCount: session.tools.length,
      tools: session.tools,
    });
  });

  // Master Metrics: Execute a discovered tool and optionally normalize rows into Divo metrics
  app.post('/api/mastermetrics/call', async (req: Request, res: Response) => {
    const headerToken = safeString(req.headers['x-mastermetrics-token'], 512);
    const token = headerToken || process.env.MASTERMETRICS_API_KEY || '';
    if (!token) {
      res.status(401).json({
        error: 'Ingresá tu API Key / Token Bearer de Master Metrics para consultar datos en vivo.',
      });
      return;
    }

    const body = req.body as {
      toolName?: string;
      args?: Record<string, unknown>;
      targetChannel?: 'meta_ads' | 'google_ads' | 'instagram' | 'facebook_organic' | 'google_my_business' | 'auto';
    };

    const toolName = safeString(body.toolName, 120);
    if (!toolName) {
      res.status(400).json({error: 'Indicá el nombre de la herramienta de Master Metrics a ejecutar.'});
      return;
    }

    const session = await initMasterMetricsSession(token);
    if (!session.ok) {
      res.status(session.status || 502).json({error: session.error});
      return;
    }

    const allowedTool = session.tools.find((t) => t.name === toolName);
    if (!allowedTool) {
      res.status(400).json({
        error: `La herramienta "${toolName}" no figura en el esquema activo de Master Metrics.`,
      });
      return;
    }

    const callRes = await callMasterMetricsRpc(
      token,
      'tools/call',
      {
        name: toolName,
        arguments: body.args && typeof body.args === 'object' ? body.args : {},
      },
      session.sessionId,
      false,
      session.authMode
    );

    if (!callRes.ok) {
      res.status(callRes.status || 502).json({error: callRes.error});
      return;
    }

    const rows = extractRowsFromMcpResult(callRes.result);
    const discoveredKeys =
      rows.length > 0 ? Array.from(new Set(rows.slice(0, 10).flatMap((r) => Object.keys(r)))) : [];

    let importedCount = 0;
    const now = new Date().toISOString();
    const target = body.targetChannel || 'auto';

    // Map rows into Divo's campaign store if target is meta_ads / google_ads or rows look like ad campaigns
    const looksLikeAds =
      target === 'meta_ads' ||
      target === 'google_ads' ||
      discoveredKeys.some((k) =>
        ['spend', 'cost', 'costo', 'inversion', 'clicks', 'clics', 'campaign_name', 'campaign'].includes(
          k.toLowerCase()
        )
      );

    if (rows.length > 0 && (target === 'meta_ads' || target === 'google_ads' || (target === 'auto' && looksLikeAds))) {
      const mapped: AdCampaignRow[] = rows.map((row, idx) => {
        const campaignName =
          safeString(row.campaign_name ?? row.campaign ?? row.campana ?? row.name, 180) ||
          'Campaña Master Metrics';
        const accountName =
          safeString(row.account_name ?? row.account ?? row.cuenta, 120) || 'Master Metrics';
        const platformStr = safeString(
          row.platform ?? row.source ?? row.channel ?? row.plataforma ?? toolName,
          80
        ).toLowerCase();
        const channel: 'meta_ads' | 'google_ads' =
          target === 'google_ads' || platformStr.includes('google')
            ? 'google_ads'
            : 'meta_ads';

        const brand = inferBrand(`${accountName} ${campaignName}`);
        const segment = inferSegment(campaignName);
        const branch = inferBranch(campaignName, brand);

        const spend = toNumber(row.spend ?? row.cost ?? row.costo ?? row.inversion ?? row.amount_spent);
        const impressions = Math.round(toNumber(row.impressions ?? row.impresiones));
        const reach = Math.round(toNumber(row.reach ?? row.alcance ?? impressions));
        const clicks = Math.round(toNumber(row.clicks ?? row.clics ?? row.link_clicks));
        const leads = Math.round(
          toNumber(
            row.leads ??
              row.conversations ??
              row.messaging_conversations_started ??
              row.conversions ??
              row.conversiones ??
              row.results
          )
        );
        const dateVal = safeString(row.date ?? row.fecha ?? row.day, 20) || now.slice(0, 10);

        return {
          id: `mm-${channel}-${Date.now()}-${idx}`,
          date: /^\d{4}-\d{2}-\d{2}/.test(dateVal) ? dateVal.slice(0, 10) : now.slice(0, 10),
          channel,
          campaignName,
          accountName,
          brand,
          segment,
          branch,
          spend,
          impressions,
          reach,
          clicks,
          leads,
          origin: 'mastermetrics_live',
          sourceLabel: `En vivo · Master Metrics (${channel === 'meta_ads' ? 'Meta' : 'Google'})`,
        };
      });

      const channelsUpdated = new Set(mapped.map((m) => m.channel));
      const remaining = appState.campaigns.filter((c) => !channelsUpdated.has(c.channel));
      appState.campaigns = [...mapped, ...remaining];
      importedCount = mapped.length;

      if (channelsUpdated.has('meta_ads')) {
        appState.sources.facebook = {
          ...appState.sources.facebook,
          origin: 'mastermetrics_live',
          lastUpdatedAt: now,
          recordCount: mapped.filter((m) => m.channel === 'meta_ads').length,
          inspectedFields: discoveredKeys.slice(0, 80),
          error: undefined,
        };
      }
      if (channelsUpdated.has('google_ads')) {
        appState.sources.google_ads = {
          ...appState.sources.google_ads,
          origin: 'mastermetrics_live',
          lastUpdatedAt: now,
          recordCount: mapped.filter((m) => m.channel === 'google_ads').length,
          inspectedFields: discoveredKeys.slice(0, 80),
          error: undefined,
        };
      }
      saveStoreAndBroadcast('mastermetrics-sync');
    }

    res.json({
      ok: true,
      toolName,
      rowsCount: rows.length,
      importedCount,
      discoveredKeys,
      rawResult: callRes.result,
      sampleRows: rows.slice(0, 10),
    });
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Divo Marketing Hub corriendo en http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error iniciando el servidor:', err);
  process.exit(1);
});
