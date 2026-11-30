import {readSheet} from 'read-excel-file/browser';
import type {Branch, Brand, Segment} from '../types';

export interface ParsedImportRow {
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
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseLocaleNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw === null || raw === undefined) return 0;
  let s = String(raw).trim();
  if (!s || s === '--' || s === '-') return 0;
  s = s.replace(/[$ARS\s%]/gi, '');
  // Handle Argentine / European "12.345,67" vs US "12,345.67"
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    const parts = s.split(',');
    if (parts[1] && parts[1].length <= 2) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDate(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (slashMatch) {
    const d = slashMatch[1].padStart(2, '0');
    const m = slashMatch[2].padStart(2, '0');
    const y = slashMatch[3].length === 2 ? `20${slashMatch[3]}` : slashMatch[3];
    return `${y}-${m}-${d}`;
  }
  return new Date().toISOString().slice(0, 10);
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
  if (lower.includes('15') || lower.includes('quince')) return 'Quinceañeras';
  if (lower.includes('egresad') || lower.includes('colaci')) return 'Egresados';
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

function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLines = clean.split(/\r?\n/).slice(0, 5).join('\n');
  const delimiter =
    (firstLines.match(/;/g)?.length || 0) > (firstLines.match(/,/g)?.length || 0)
      ? ';'
      : firstLines.includes('\t')
        ? '\t'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function mapMatrixToRows(matrix: unknown[][], channel: 'meta_ads' | 'google_ads'): ParsedImportRow[] {
  // Find header row (Google Ads exports often have 2 title rows before headers)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 6); i++) {
    const joined = matrix[i].map((c) => normalizeHeader(String(c ?? ''))).join(' ');
    if (
      joined.includes('campana') ||
      joined.includes('campaign') ||
      joined.includes('importe gastado') ||
      joined.includes('cost') ||
      joined.includes('costo') ||
      joined.includes('spend')
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = (matrix[headerIdx] || []).map((c) => normalizeHeader(String(c ?? '')));

  const findCol = (candidates: string[]): number => {
    for (const cand of candidates) {
      const exact = headers.findIndex((h) => h === cand);
      if (exact !== -1) return exact;
    }
    for (const cand of candidates) {
      const partial = headers.findIndex((h) => h.includes(cand));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const colCampaign = findCol(['nombre de la campana', 'campaign name', 'campana', 'campaign']);
  const colDate = findCol(['dia', 'day', 'date', 'fecha', 'inicio del informe', 'reporting starts']);
  const colSpend = findCol([
    'importe gastado',
    'amount spent',
    'spend',
    'costo',
    'cost',
    'inversion',
  ]);
  const colImpressions = findCol(['impresiones', 'impressions', 'impr']);
  const colReach = findCol(['alcance', 'reach']);
  const colClicks = findCol(['clics en el enlace', 'link clicks', 'clics', 'clicks']);
  const colLeads = findCol([
    'conversaciones con mensajes iniciadas',
    'messaging conversations started',
    'nuevos contactos de mensajes',
    'resultados',
    'results',
    'conversiones',
    'conversions',
    'leads',
  ]);
  const colAccount = findCol(['nombre de la cuenta', 'account name', 'cuenta']);

  if (colCampaign === -1 && colSpend === -1) {
    throw new Error(
      'No reconocimos las columnas de Campaña o Inversión/Costo. Verificá que sea un export estándar de Meta Ads o Google Ads.'
    );
  }

  const results: ParsedImportRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!rawRow || rawRow.length === 0) continue;
    const campaignName =
      colCampaign !== -1 ? String(rawRow[colCampaign] ?? '').trim() : `Campaña ${r}`;
    if (
      !campaignName ||
      campaignName.toLowerCase().startsWith('total') ||
      campaignName.toLowerCase() === 'resultados totales'
    ) {
      continue;
    }

    const spend = colSpend !== -1 ? parseLocaleNumber(rawRow[colSpend]) : 0;
    const impressions = colImpressions !== -1 ? Math.round(parseLocaleNumber(rawRow[colImpressions])) : 0;
    const reach =
      colReach !== -1 ? Math.round(parseLocaleNumber(rawRow[colReach])) : impressions;
    const clicks = colClicks !== -1 ? Math.round(parseLocaleNumber(rawRow[colClicks])) : 0;
    const leads = colLeads !== -1 ? Math.round(parseLocaleNumber(rawRow[colLeads])) : 0;
    const accountName =
      colAccount !== -1 ? String(rawRow[colAccount] ?? '').trim() : undefined;
    const date = colDate !== -1 ? normalizeDate(rawRow[colDate]) : new Date().toISOString().slice(0, 10);

    const combined = `${accountName || ''} ${campaignName}`;
    const brand = inferBrand(combined);
    const segment = inferSegment(campaignName);
    const branch = inferBranch(campaignName);

    // Filter completely empty summary rows
    if (spend === 0 && impressions === 0 && clicks === 0 && leads === 0) continue;

    results.push({
      date,
      campaignName,
      accountName: accountName || (channel === 'meta_ads' ? 'Meta Ads CSV' : 'Google Ads CSV'),
      brand,
      segment,
      branch,
      spend,
      impressions,
      reach,
      clicks,
      leads,
    });
  }

  if (results.length === 0) {
    throw new Error('El archivo no contiene filas válidas con métricas de campaña.');
  }

  return results;
}

export async function parseAdsSpreadsheetFile(
  file: File,
  channel: 'meta_ads' | 'google_ads'
): Promise<ParsedImportRow[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const rows = await readSheet(file);
    return mapMatrixToRows(rows as unknown[][], channel);
  }
  const text = await file.text();
  const matrix = parseCsvText(text);
  return mapMatrixToRows(matrix, channel);
}
