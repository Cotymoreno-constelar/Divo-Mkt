import {WINDSOR_CONNECTOR_SCHEMAS} from '../data/seedData';
import type {
  AdCampaignRow,
  Branch,
  Brand,
  DivoAppState,
  GbpBranchMetric,
  MasterMetricsToolInfo,
  OrganicAccountMetric,
  OrganicPostMetric,
  Segment,
  WindsorConnectorId,
} from '../types';
import type {ParsedImportRow} from './fileImport';

const MASTERMETRICS_MCP_URL = 'https://api.mastermetrics.com/api/v2/mcp';

async function tryParseJsonResponse(resp: Response): Promise<{
  isJson: boolean;
  isBackendMissing: boolean;
  data: Record<string, unknown> | null;
  rawText: string;
}> {
  const rawText = await resp.text();
  const contentType = resp.headers.get('content-type') || '';
  if (resp.status === 404 || (!contentType.includes('application/json') && !rawText.trim().startsWith('{'))) {
    return {isJson: false, isBackendMissing: true, data: null, rawText};
  }
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    return {isJson: true, isBackendMissing: false, data: parsed, rawText};
  } catch {
    return {isJson: false, isBackendMissing: true, data: null, rawText};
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

function inferBranch(text: string): Branch {
  const lower = text.toLowerCase();
  if (lower.includes('ruta 20') || lower.includes('fuerza')) return 'Ruta 20';
  if (lower.includes('san vicente')) return 'San Vicente';
  if (lower.includes('martinoll') || lower.includes('belgrano')) return 'Recta Martinolli';
  if (lower.includes('villa mar') || lower.includes('vm')) return 'Villa María';
  return '9 de Julio';
}

function toNum(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/,/g, '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function strVal(v: unknown, maxLen = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
}

function safeUrl(v: unknown): string {
  const s = strVal(v, 500);
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

async function directMasterMetricsRpc(
  token: string,
  method: string,
  params: Record<string, unknown>,
  sessionId?: string | null,
  isNotification = false,
  authMode: 'bearer' | 'x-api-key' = 'bearer'
): Promise<{
  ok: boolean;
  status: number;
  sessionId: string | null;
  result?: unknown;
  error?: string;
}> {
  const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (authMode === 'x-api-key') {
    headers['x-api-key'] = cleanToken;
  } else {
    headers.Authorization = `Bearer ${cleanToken}`;
  }
  if (sessionId) headers['mcp-session-id'] = sessionId;

  const body = isNotification
    ? {jsonrpc: '2.0', method, params}
    : {jsonrpc: '2.0', id: Date.now(), method, params};

  const resp = await fetch(MASTERMETRICS_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const nextSid = resp.headers.get('mcp-session-id') || sessionId || null;
  const text = await resp.text();

  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      sessionId: nextSid,
      error:
        resp.status === 401 || resp.status === 403
          ? 'Token de Master Metrics inválido o vencido. Revisá tu credencial.'
          : `Master Metrics respondió HTTP ${resp.status}: ${text.slice(0, 200)}`,
    };
  }

  if (isNotification || !text.trim()) {
    return {ok: true, status: resp.status, sessionId: nextSid, result: null};
  }

  let parsed: Record<string, unknown> | null = null;
  const ctype = resp.headers.get('content-type') || '';
  if (ctype.includes('text/event-stream') || text.startsWith('event:') || text.startsWith('data:')) {
    const lines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const cand = JSON.parse(lines[i]) as Record<string, unknown>;
        if (cand && ('result' in cand || 'error' in cand)) {
          parsed = cand;
          break;
        }
      } catch {
        // continue
      }
    }
  } else {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        status: 502,
        sessionId: nextSid,
        error: `Master Metrics devolvió un formato inesperado (HTTP ${resp.status}): "${text.slice(0, 140)}"`,
      };
    }
  }

  if (!parsed) {
    return {
      ok: false,
      status: 502,
      sessionId: nextSid,
      error: `No se pudo interpretar la respuesta de Master Metrics (HTTP ${resp.status}).`,
    };
  }

  if (parsed.error && typeof parsed.error === 'object') {
    const e = parsed.error as {message?: string};
    return {
      ok: false,
      status: 400,
      sessionId: nextSid,
      error: e.message || 'Error en llamada MCP de Master Metrics.',
    };
  }

  return {ok: true, status: resp.status, sessionId: nextSid, result: parsed.result};
}

async function initDirectMasterMetrics(token: string): Promise<{
  ok: boolean;
  sessionId: string | null;
  authMode: 'bearer' | 'x-api-key';
  error?: string;
}> {
  let authMode: 'bearer' | 'x-api-key' = 'bearer';
  let init = await directMasterMetricsRpc(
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
    const retry = await directMasterMetricsRpc(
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
    if (retry.ok) {
      init = retry;
      authMode = 'x-api-key';
    }
  }

  if (!init.ok) {
    return {ok: false, sessionId: init.sessionId, authMode, error: init.error};
  }
  if (init.sessionId) {
    await directMasterMetricsRpc(
      token,
      'notifications/initialized',
      {},
      init.sessionId,
      true,
      authMode
    ).catch(() => null);
  }
  return {ok: true, sessionId: init.sessionId, authMode};
}

function extractMcpRows(result: unknown): Array<Record<string, unknown>> {
  if (!result || typeof result !== 'object') return [];
  const r = result as {
    structuredContent?: unknown;
    content?: Array<{type?: string; text?: string}>;
  };
  const extractArr = (val: unknown): Array<Record<string, unknown>> => {
    if (Array.isArray(val)) {
      return val.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
    }
    if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      for (const k of ['data', 'rows', 'results', 'items', 'campaigns', 'records', 'accounts']) {
        if (Array.isArray(obj[k])) {
          return (obj[k] as unknown[]).filter(
            (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
          );
        }
      }
    }
    return [];
  };

  if (r.structuredContent) {
    const arr = extractArr(r.structuredContent);
    if (arr.length > 0) return arr;
  }
  if (Array.isArray(r.content)) {
    for (const block of r.content) {
      if (block && typeof block.text === 'string') {
        try {
          const parsed = JSON.parse(block.text);
          const arr = extractArr(parsed);
          if (arr.length > 0) return arr;
        } catch {
          // plain text
        }
      }
    }
  }
  return [];
}

function normalizeCampaignRowsFromGeneric(
  rows: Array<Record<string, unknown>>,
  targetChannel: 'auto' | 'meta_ads' | 'google_ads',
  toolName: string,
  origin: 'mastermetrics_live' | 'windsor_live'
): AdCampaignRow[] {
  const now = new Date().toISOString();
  return rows.map((row, idx) => {
    const campaignName =
      strVal(row.campaign_name ?? row.campaign ?? row.campana ?? row.name, 180) ||
      'Campaña sin nombre';
    const accountName =
      strVal(row.account_name ?? row.account ?? row.cuenta, 120) ||
      (origin === 'mastermetrics_live' ? 'Master Metrics' : 'Windsor.ai');
    const platformStr = strVal(
      row.platform ?? row.source ?? row.channel ?? row.plataforma ?? toolName,
      80
    ).toLowerCase();
    const channel: 'meta_ads' | 'google_ads' =
      targetChannel === 'google_ads' || platformStr.includes('google')
        ? 'google_ads'
        : 'meta_ads';

    const brand = inferBrand(`${accountName} ${campaignName}`);
    const segment = inferSegment(campaignName);
    const branch = inferBranch(campaignName);
    const spend = toNum(row.spend ?? row.cost ?? row.costo ?? row.inversion ?? row.amount_spent);
    const impressions = Math.round(toNum(row.impressions ?? row.impresiones));
    const reach = Math.round(toNum(row.reach ?? row.alcance ?? impressions));
    const clicks = Math.round(toNum(row.clicks ?? row.clics ?? row.link_clicks));
    const leads = Math.round(
      toNum(
        row.leads ??
          row.conversations ??
          row.actions_onsite_conversion_total_messaging_connection ??
          row.messaging_conversations_started ??
          row.conversions ??
          row.conversiones ??
          row.results
      )
    );
    const dStr = strVal(row.date ?? row.fecha ?? row.day, 20) || now.slice(0, 10);

    return {
      id: `${origin === 'mastermetrics_live' ? 'mm' : 'w'}-${channel}-${Date.now()}-${idx}`,
      date: /^\d{4}-\d{2}-\d{2}/.test(dStr) ? dStr.slice(0, 10) : now.slice(0, 10),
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
      origin,
      sourceLabel:
        origin === 'mastermetrics_live'
          ? `En vivo · Master Metrics (${channel === 'meta_ads' ? 'Meta' : 'Google'})`
          : `En vivo · Windsor.ai (${channel === 'meta_ads' ? 'facebook' : 'google_ads'})`,
    };
  });
}

export async function inspectMasterMetrics(token: string): Promise<{
  tools: MasterMetricsToolInfo[];
  viaDirect: boolean;
}> {
  let backendConfirmed = false;
  try {
    const resp = await fetch('/api/mastermetrics/inspect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {'x-mastermetrics-token': token} : {}),
      },
      body: JSON.stringify({}),
    });
    const parsed = await tryParseJsonResponse(resp);
    if (!parsed.isBackendMissing) {
      backendConfirmed = true;
      if (!resp.ok) {
        throw new Error(String(parsed.data?.error || 'Error conectando con Master Metrics.'));
      }
      return {
        tools: (parsed.data?.tools as MasterMetricsToolInfo[]) || [],
        viaDirect: false,
      };
    }
  } catch (err) {
    if (backendConfirmed) throw err;
  }

  // Fallback: direct browser call to Master Metrics MCP
  if (!token.trim()) {
    throw new Error('Ingresá tu API Key / Token Bearer de Master Metrics para inspeccionar.');
  }
  const init = await initDirectMasterMetrics(token.trim());
  if (!init.ok) {
    throw new Error(init.error || 'No se pudo inicializar sesión con Master Metrics.');
  }
  const listRes = await directMasterMetricsRpc(
    token.trim(),
    'tools/list',
    {},
    init.sessionId,
    false,
    init.authMode
  );
  if (!listRes.ok) {
    throw new Error(listRes.error || 'No se pudieron listar las herramientas de Master Metrics.');
  }
  const resObj = (listRes.result || {}) as {tools?: MasterMetricsToolInfo[]};
  return {
    tools: Array.isArray(resObj.tools) ? resObj.tools : [],
    viaDirect: true,
  };
}

export async function callMasterMetrics(params: {
  token: string;
  toolName: string;
  args: Record<string, unknown>;
  targetChannel: 'auto' | 'meta_ads' | 'google_ads';
}): Promise<{
  rowsCount: number;
  importedCount: number;
  discoveredKeys: string[];
  sampleRows: Array<Record<string, unknown>>;
  rawResult: unknown;
  mappedCampaigns?: AdCampaignRow[];
  viaDirect: boolean;
}> {
  const {token, toolName, args, targetChannel} = params;

  let backendConfirmed = false;
  try {
    const resp = await fetch('/api/mastermetrics/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {'x-mastermetrics-token': token} : {}),
      },
      body: JSON.stringify({toolName, args, targetChannel}),
    });
    const parsed = await tryParseJsonResponse(resp);
    if (!parsed.isBackendMissing) {
      backendConfirmed = true;
      if (!resp.ok) {
        throw new Error(String(parsed.data?.error || 'Error ejecutando Master Metrics.'));
      }
      return {
        rowsCount: Number(parsed.data?.rowsCount || 0),
        importedCount: Number(parsed.data?.importedCount || 0),
        discoveredKeys: (parsed.data?.discoveredKeys as string[]) || [],
        sampleRows: (parsed.data?.sampleRows as Array<Record<string, unknown>>) || [],
        rawResult: parsed.data?.rawResult,
        viaDirect: false,
      };
    }
  } catch (err) {
    if (backendConfirmed) throw err;
  }

  // Fallback direct browser MCP call
  if (!token.trim()) {
    throw new Error('Ingresá tu API Key / Token Bearer de Master Metrics.');
  }
  const init = await initDirectMasterMetrics(token.trim());
  if (!init.ok) throw new Error(init.error || 'Error inicializando Master Metrics.');
  const callRes = await directMasterMetricsRpc(
    token.trim(),
    'tools/call',
    {name: toolName, arguments: args},
    init.sessionId,
    false,
    init.authMode
  );
  if (!callRes.ok) throw new Error(callRes.error || 'Error consultando Master Metrics.');

  const rows = extractMcpRows(callRes.result);
  const discoveredKeys =
    rows.length > 0 ? Array.from(new Set(rows.slice(0, 10).flatMap((r) => Object.keys(r)))) : [];
  const looksLikeAds =
    targetChannel === 'meta_ads' ||
    targetChannel === 'google_ads' ||
    discoveredKeys.some((k) =>
      ['spend', 'cost', 'costo', 'inversion', 'clicks', 'clics', 'campaign_name', 'campaign'].includes(
        k.toLowerCase()
      )
    );

  const mappedCampaigns =
    rows.length > 0 && looksLikeAds
      ? normalizeCampaignRowsFromGeneric(rows, targetChannel, toolName, 'mastermetrics_live')
      : undefined;

  return {
    rowsCount: rows.length,
    importedCount: mappedCampaigns ? mappedCampaigns.length : 0,
    discoveredKeys,
    sampleRows: rows.slice(0, 10),
    rawResult: callRes.result,
    mappedCampaigns,
    viaDirect: true,
  };
}

export async function inspectWindsorFields(
  apiKey: string,
  connector: WindsorConnectorId
): Promise<{discoveredFields: string[]; viaDirect: boolean}> {
  let backendConfirmed = false;
  try {
    const resp = await fetch(`/api/windsor/fields?connector=${connector}`, {
      headers: apiKey ? {'x-windsor-api-key': apiKey} : {},
    });
    const parsed = await tryParseJsonResponse(resp);
    if (!parsed.isBackendMissing) {
      backendConfirmed = true;
      if (!resp.ok) {
        throw new Error(String(parsed.data?.error || 'Error inspeccionando Windsor.ai.'));
      }
      return {
        discoveredFields: (parsed.data?.discoveredFields as string[]) || [],
        viaDirect: false,
      };
    }
  } catch (err) {
    if (backendConfirmed) throw err;
  }

  if (!apiKey.trim()) {
    throw new Error('Ingresá tu API key de Windsor.ai para inspeccionar los campos.');
  }
  const url = new URL(`/${connector}/fields`, 'https://connectors.windsor.ai');
  url.searchParams.set('api_key', apiKey.trim());
  const resp = await fetch(url.toString());
  const parsed = await tryParseJsonResponse(resp);
  if (!resp.ok || !parsed.isJson) {
    throw new Error(`Windsor.ai respondió HTTP ${resp.status}`);
  }
  const raw = parsed.data as unknown;
  let fields: string[] = [];
  if (Array.isArray(raw)) {
    fields = raw.map((x) => (typeof x === 'string' ? x : String((x as {name?: unknown}).name || ''))).filter(Boolean);
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.fields)) fields = obj.fields.map(String);
    else if (Array.isArray(obj.data)) {
      fields = obj.data.map((x) => (typeof x === 'string' ? x : String((x as {name?: unknown}).name || ''))).filter(Boolean);
    } else fields = Object.keys(obj);
  }
  return {discoveredFields: fields, viaDirect: true};
}

export async function syncWindsorConnectors(params: {
  apiKey: string;
  connectors: WindsorConnectorId[];
  datePreset: string;
}): Promise<{
  viaDirect: boolean;
  summaryText: string;
  anyOk: boolean;
  localPatch?: Partial<DivoAppState>;
}> {
  const {apiKey, connectors, datePreset} = params;

  let backendConfirmed = false;
  try {
    const resp = await fetch('/api/windsor/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? {'x-windsor-api-key': apiKey} : {}),
      },
      body: JSON.stringify({connectors, datePreset}),
    });
    const parsed = await tryParseJsonResponse(resp);
    if (!parsed.isBackendMissing) {
      backendConfirmed = true;
      if (!resp.ok) {
        throw new Error(String(parsed.data?.error || 'Error sincronizando con Windsor.ai.'));
      }
      const results = (parsed.data?.results || {}) as Record<
        string,
        {ok: boolean; count: number; error?: string}
      >;
      const summaryText = Object.entries(results)
        .map(([k, v]) => (v.ok ? `${k}: ${v.count} filas` : `${k}: error (${v.error})`))
        .join(' · ');
      return {
        viaDirect: false,
        summaryText: summaryText || 'Sincronización completada.',
        anyOk: Object.values(results).some((r) => r.ok),
      };
    }
  } catch (err) {
    if (backendConfirmed) throw err;
  }

  // Fallback direct browser Windsor.ai sync
  if (!apiKey.trim()) {
    throw new Error('Ingresá tu API key de Windsor.ai para sincronizar en vivo.');
  }

  const now = new Date().toISOString();
  const nextCampaigns: AdCampaignRow[] = [];
  const nextOrganicAccounts: OrganicAccountMetric[] = [];
  const nextOrganicPosts: OrganicPostMetric[] = [];
  const nextGbp: GbpBranchMetric[] = [];
  const summaryParts: string[] = [];
  let anyOk = false;

  for (const connector of connectors) {
    const schema = WINDSOR_CONNECTOR_SCHEMAS[connector];
    const url = new URL(`/${connector}`, 'https://connectors.windsor.ai');
    url.searchParams.set('api_key', apiKey.trim());
    url.searchParams.set('date_preset', datePreset);
    url.searchParams.set('fields', schema.verifiedFields.join(','));

    try {
      const resp = await fetch(url.toString());
      const parsed = await tryParseJsonResponse(resp);
      if (!resp.ok || !parsed.isJson) {
        summaryParts.push(`${connector}: HTTP ${resp.status}`);
        continue;
      }
      const rawRows: Array<Record<string, unknown>> = Array.isArray(parsed.data)
        ? (parsed.data as Array<Record<string, unknown>>)
        : Array.isArray((parsed.data as {data?: unknown})?.data)
          ? ((parsed.data as {data: Array<Record<string, unknown>>}).data)
          : [];

      anyOk = true;
      summaryParts.push(`${connector}: ${rawRows.length} filas`);

      if (connector === 'facebook' || connector === 'google_ads') {
        const mapped = normalizeCampaignRowsFromGeneric(
          rawRows,
          connector === 'facebook' ? 'meta_ads' : 'google_ads',
          connector,
          'windsor_live'
        );
        nextCampaigns.push(...mapped);
      } else if (connector === 'instagram' || connector === 'facebook_organic') {
        const net = connector === 'instagram' ? 'Instagram' : 'Facebook';
        rawRows.forEach((row, i) => {
          const handle = strVal(row.username ?? row.page_name ?? row.account_name, 100) || net;
          const brand = inferBrand(handle);
          nextOrganicAccounts.push({
            id: `w-acc-${net}-${i}`,
            brand,
            network: net,
            accountHandle: handle,
            followers: Math.round(toNum(row.followers_count ?? row.page_fans)),
            reach: Math.round(toNum(row.reach ?? row.page_impressions_unique)),
            interactions: Math.round(toNum(row.page_engaged_users ?? row.media_like_count)),
            profileViews: Math.round(toNum(row.profile_views ?? row.views)),
            origin: 'windsor_live',
            updatedAt: now,
          });
          const mediaId = strVal(row.media_id ?? row.post_id, 120);
          if (mediaId) {
            nextOrganicPosts.push({
              id: `w-post-${connector}-${i}`,
              brand,
              network: net,
              mediaId,
              permalink: safeUrl(row.media_permalink ?? row.post_permalink),
              mediaType: strVal(row.media_type, 40) || 'POST',
              caption: strVal(row.caption ?? row.post_message, 300) || 'Publicación orgánica',
              publishedDate: strVal(row.timestamp ?? row.date, 20).slice(0, 10) || now.slice(0, 10),
              reach: Math.round(toNum(row.media_reach ?? row.post_impressions_unique)),
              likes: Math.round(toNum(row.media_like_count ?? row.post_reactions)),
              comments: Math.round(toNum(row.media_comments_count ?? row.post_comments)),
              saved: Math.round(toNum(row.media_saved)),
              shares: Math.round(toNum(row.media_shares ?? row.post_shares)),
              origin: 'windsor_live',
            });
          }
        });
      } else if (connector === 'google_my_business') {
        rawRows.forEach((row) => {
          const locName = strVal(row.location_name ?? row.account_name, 140) || 'Sucursal';
          nextGbp.push({
            branch: inferBranch(locName),
            locationName: locName,
            rating: Number(toNum(row.review_average_rating).toFixed(1)),
            totalReviews: Math.round(toNum(row.review_total_count)),
            newReviews30d: Math.round(toNum(row.review_count)),
            viewsMaps: Math.round(toNum(row.views_maps)),
            viewsSearch: Math.round(toNum(row.views_search)),
            actionsPhone: Math.round(toNum(row.actions_phone)),
            actionsDirections: Math.round(toNum(row.actions_driving_directions)),
            actionsWebsite: Math.round(toNum(row.actions_website)),
            latestReviewComment: strVal(row.review_comment, 240) || undefined,
            origin: 'windsor_live',
            updatedAt: now,
          });
        });
      }
    } catch (err) {
      summaryParts.push(`${connector}: ${err instanceof Error ? err.message : 'error'}`);
    }
  }

  return {
    viaDirect: true,
    summaryText: summaryParts.join(' · '),
    anyOk,
    localPatch: {
      ...(nextCampaigns.length > 0 ? {campaigns: nextCampaigns} : {}),
      ...(nextOrganicAccounts.length > 0 ? {organicAccounts: nextOrganicAccounts} : {}),
      ...(nextOrganicPosts.length > 0 ? {organicPosts: nextOrganicPosts} : {}),
      ...(nextGbp.length > 0 ? {gbpBranches: nextGbp} : {}),
    },
  };
}

export async function importAdsRowsClient(params: {
  channel: 'meta_ads' | 'google_ads';
  fileName: string;
  rows: ParsedImportRow[];
}): Promise<{importedCount: number; viaDirect: boolean; mappedCampaigns?: AdCampaignRow[]}> {
  const {channel, fileName, rows} = params;
  let backendConfirmed = false;
  try {
    const resp = await fetch('/api/import-ads', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({channel, fileName, rows}),
    });
    const parsed = await tryParseJsonResponse(resp);
    if (!parsed.isBackendMissing) {
      backendConfirmed = true;
      if (!resp.ok) {
        throw new Error(String(parsed.data?.error || 'Error importando datos.'));
      }
      return {importedCount: Number(parsed.data?.importedCount || rows.length), viaDirect: false};
    }
  } catch (err) {
    if (backendConfirmed) throw err;
  }

  const mappedCampaigns: AdCampaignRow[] = rows.map((r, i) => ({
    id: `csv-${channel}-${Date.now()}-${i}`,
    date: r.date,
    channel,
    campaignName: r.campaignName,
    accountName: r.accountName || (channel === 'meta_ads' ? 'Meta Ads CSV' : 'Google Ads CSV'),
    brand: r.brand,
    segment: r.segment,
    branch: r.branch,
    spend: r.spend,
    impressions: r.impressions,
    reach: r.reach,
    clicks: r.clicks,
    leads: r.leads,
    origin: 'csv_excel',
    sourceLabel: `CSV/Excel · ${fileName}`,
  }));

  return {
    importedCount: mappedCampaigns.length,
    viaDirect: true,
    mappedCampaigns,
  };
}
