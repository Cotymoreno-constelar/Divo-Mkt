import {Branch, Brand, DataOrigin} from '../types';

export const BRANDS: Brand[] = ['Divo Trajes', 'Divo Fem'];

export const BRANCHES: Branch[] = [
  'Ruta 20',
  '9 de Julio',
  'San Vicente',
  'Recta Martinolli',
  'Villa María',
];

export const DIVO_FEM_BRANCHES: Branch[] = ['9 de Julio', 'Villa María'];

export function formatARS(value: number): string {
  const rounded = Math.round(value || 0);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
}

export function formatNumber(value: number): string {
  const rounded = Math.round(value || 0);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals).replace('.', ',')}%`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

export function formatDateTimeAR(isoString: string | null | undefined): string {
  if (!isoString) return 'Sin actualizar';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return isoString;
  }
}

export function originLabel(origin: DataOrigin): string {
  switch (origin) {
    case 'mastermetrics_live':
      return 'En vivo · Master Metrics';
    case 'windsor_live':
      return 'En vivo · Windsor.ai';
    case 'csv_excel':
      return 'Archivo CSV/Excel';
    case 'manual_owl':
      return 'Carga semanal CRM Owl';
    case 'ejemplo':
    default:
      return 'Ejemplo';
  }
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
