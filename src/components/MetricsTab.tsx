import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ExternalLink,
  MapPin,
  MessageCircle,
  Search,
  Star,
  TrendingUp,
} from 'lucide-react';
import type {Branch, Brand, DivoAppState, Segment} from '../types';
import {
  BRANCHES,
  BRANDS,
  formatARS,
  formatDateTimeAR,
  formatNumber,
  formatPercent,
  formatShortDate,
  isValidSafeUrl,
  originLabel,
} from '../utils/formatters';
import {EvolutionChart} from './EvolutionChart';

interface MetricsTabProps {
  state: DivoAppState;
  onOpenSources: () => void;
  onOpenManualOwl: () => void;
}

type DatePresetFilter = 'nov_2026' | 'last_30d' | 'last_90d' | 'all';
type SortField = 'date' | 'spend' | 'leads' | 'cpl' | 'clicks';

const SEGMENTS: Segment[] = ['Novios', 'Quinceañeras', 'Egresados', 'Eventos'];

export const MetricsTab: React.FC<MetricsTabProps> = ({
  state,
  onOpenSources,
  onOpenManualOwl,
}) => {
  const [brandFilter, setBrandFilter] = useState<'Todas' | Brand>('Todas');
  const [segmentFilter, setSegmentFilter] = useState<'Todos' | Segment>('Todos');
  const [branchFilter, setBranchFilter] = useState<'Todas' | Branch>('Todas');
  const [dateRange, setDateRange] = useState<DatePresetFilter>('nov_2026');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('spend');
  const [sortAsc, setSortAsc] = useState(false);

  // Filter campaigns
  const filteredCampaigns = useMemo(() => {
    return state.campaigns.filter((c) => {
      if (brandFilter !== 'Todas' && c.brand !== brandFilter) return false;
      if (segmentFilter !== 'Todos' && c.segment !== segmentFilter) return false;
      if (branchFilter !== 'Todas' && c.branch !== branchFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !c.campaignName.toLowerCase().includes(q) &&
          !c.branch.toLowerCase().includes(q) &&
          !c.segment.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (dateRange === 'nov_2026') {
        return c.date >= '2026-11-01' && c.date <= '2026-11-30';
      }
      if (dateRange === 'last_30d') {
        return c.date >= '2026-10-31';
      }
      if (dateRange === 'last_90d') {
        return c.date >= '2026-09-01';
      }
      return true;
    });
  }, [state.campaigns, brandFilter, segmentFilter, branchFilter, dateRange, searchQuery]);

  // Filter manual CRM Owl entries
  const filteredManualEntries = useMemo(() => {
    return state.manualEntries.filter((e) => {
      if (brandFilter !== 'Todas' && e.brand !== brandFilter) return false;
      if (branchFilter !== 'Todas' && e.branch !== branchFilter) return false;
      if (dateRange === 'nov_2026') {
        return e.weekStart >= '2026-11-01' && e.weekStart <= '2026-11-30';
      }
      if (dateRange === 'last_30d') {
        return e.weekStart >= '2026-10-25';
      }
      return true;
    });
  }, [state.manualEntries, brandFilter, branchFilter, dateRange]);

  // Aggregate Paid KPIs
  const paidTotals = useMemo(() => {
    let spend = 0;
    let reach = 0;
    let impressions = 0;
    let clicks = 0;
    let leads = 0;

    let metaSpend = 0;
    let metaLeads = 0;
    let metaClicks = 0;
    let googleSpend = 0;
    let googleLeads = 0;
    let googleClicks = 0;

    for (const c of filteredCampaigns) {
      spend += c.spend;
      reach += c.reach;
      impressions += c.impressions;
      clicks += c.clicks;
      leads += c.leads;

      if (c.channel === 'meta_ads') {
        metaSpend += c.spend;
        metaLeads += c.leads;
        metaClicks += c.clicks;
      } else {
        googleSpend += c.spend;
        googleLeads += c.leads;
        googleClicks += c.clicks;
      }
    }

    return {
      spend,
      reach,
      impressions,
      clicks,
      leads,
      cpl: leads > 0 ? spend / leads : 0,
      metaSpend,
      metaLeads,
      metaClicks,
      metaCpl: metaLeads > 0 ? metaSpend / metaLeads : 0,
      googleSpend,
      googleLeads,
      googleClicks,
      googleCpl: googleLeads > 0 ? googleSpend / googleLeads : 0,
    };
  }, [filteredCampaigns]);

  // Aggregate Manual Owl CRM Totals
  const commercialTotals = useMemo(() => {
    let orders = 0;
    let revenue = 0;
    let appointments = 0;
    for (const e of filteredManualEntries) {
      orders += e.notasDePedido;
      revenue += e.facturacionArs;
      appointments += e.citasAgendadas;
    }
    const avgTicket = orders > 0 ? revenue / orders : 0;
    const goalProgress =
      state.commercialGoals.monthlyOrdersTarget > 0
        ? (orders / state.commercialGoals.monthlyOrdersTarget) * 100
        : 0;
    return {orders, revenue, appointments, avgTicket, goalProgress};
  }, [filteredManualEntries, state.commercialGoals]);

  // Filtered Organic Accounts & Posts
  const filteredOrganicAccounts = useMemo(() => {
    return state.organicAccounts.filter(
      (a) => brandFilter === 'Todas' || a.brand === brandFilter
    );
  }, [state.organicAccounts, brandFilter]);

  const filteredOrganicPosts = useMemo(() => {
    return state.organicPosts
      .filter((p) => brandFilter === 'Todas' || p.brand === brandFilter)
      .sort((a, b) => b.reach - a.reach);
  }, [state.organicPosts, brandFilter]);

  // Filtered GBP branches
  const filteredGbpBranches = useMemo(() => {
    return state.gbpBranches.filter((g) => {
      if (branchFilter !== 'Todas' && g.branch !== branchFilter) return false;
      if (brandFilter === 'Divo Fem') {
        return g.branch === '9 de Julio' || g.branch === 'Villa María';
      }
      return true;
    });
  }, [state.gbpBranches, branchFilter, brandFilter]);

  // Compute Simple Alerts
  const alerts = useMemo(() => {
    const items: Array<{
      id: string;
      severity: 'warning' | 'critical';
      title: string;
      detail: string;
      source: string;
    }> = [];

    // 1. Campaigns with CPL above average (min 5 leads to avoid noise)
    if (paidTotals.cpl > 0) {
      const highCplCampaigns = filteredCampaigns.filter(
        (c) => c.leads >= 5 && c.spend / c.leads > paidTotals.cpl * 1.25
      );
      for (const hc of highCplCampaigns.slice(0, 2)) {
        const cpl = hc.spend / hc.leads;
        items.push({
          id: `cpl-${hc.id}`,
          severity: 'warning',
          title: `CPL por encima del promedio en "${hc.campaignName}"`,
          detail: `Costo por lead de ${formatARS(cpl)} frente a ${formatARS(paidTotals.cpl)} promedio (${hc.branch} · ${hc.segment}).`,
          source: hc.sourceLabel,
        });
      }
    }

    // 2. Branch without new Google Business reviews in 30 days
    for (const gbp of state.gbpBranches) {
      if (gbp.newReviews30d === 0) {
        items.push({
          id: `gbp-${gbp.branch}`,
          severity: 'warning',
          title: `Sucursal ${gbp.branch} sin reseñas nuevas en 30 días`,
          detail: `Registra 0 reseñas nuevas en el último mes (${gbp.totalReviews} acumuladas). Conviene activar pedido de reseña post-retiro.`,
          source: `${originLabel(gbp.origin)} · Google Business`,
        });
      }
    }

    // 3. Monthly commercial goal risk (for Nov 2026)
    const target = state.commercialGoals.monthlyOrdersTarget;
    if (commercialTotals.orders < target * 0.92) {
      const faltan = Math.max(0, target - commercialTotals.orders);
      items.push({
        id: 'goal-risk',
        severity: 'critical',
        title: `Meta del mes en riesgo: ${formatPercent(commercialTotals.goalProgress)} completado`,
        detail: `Llevamos ${formatNumber(commercialTotals.orders)} notas de pedido sobre ${formatNumber(target)} objetivo (faltan ${formatNumber(faltan)}). Ticket promedio actual: ${formatARS(commercialTotals.avgTicket)}.`,
        source: 'Carga semanal CRM Owl',
      });
    }

    return items;
  }, [filteredCampaigns, paidTotals.cpl, state.gbpBranches, commercialTotals, state.commercialGoals]);

  // Sorted campaign table
  const sortedCampaigns = useMemo(() => {
    return [...filteredCampaigns].sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortField === 'date') {
        return sortAsc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
      }
      if (sortField === 'spend') {
        va = a.spend;
        vb = b.spend;
      } else if (sortField === 'leads') {
        va = a.leads;
        vb = b.leads;
      } else if (sortField === 'clicks') {
        va = a.clicks;
        vb = b.clicks;
      } else if (sortField === 'cpl') {
        va = a.leads > 0 ? a.spend / a.leads : 9999999;
        vb = b.leads > 0 ? b.spend / b.leads : 9999999;
      }
      return sortAsc ? va - vb : vb - va;
    });
  }, [filteredCampaigns, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const metaSource = state.sources.facebook;
  const googleSource = state.sources.google_ads;
  const igSource = state.sources.instagram;
  const gbpSource = state.sources.google_my_business;
  const owlSource = state.sources.manual_owl;

  const hasAnyExamplePaid =
    metaSource?.origin === 'ejemplo' || googleSource?.origin === 'ejemplo';

  return (
    <div className="space-y-8">
      {/* Banner de estado de fuentes si hay datos de ejemplo */}
      {hasAnyExamplePaid && (
        <div className="bg-[#F6F1E5] border border-[#E2D5B5] rounded-xl px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="text-sm text-[#111111]">
            <span className="font-semibold">Vista con datos de ejemplo.</span>{' '}
            <span className="text-[#5C5953]">
              Conectá tu cuenta de Master Metrics (o Windsor.ai) para leer Meta Ads, Google Ads, Instagram, Facebook y Google Business en vivo, o subí tus exports CSV/Excel.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSources}
              className="px-3.5 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Conectar Master Metrics / CSV
            </button>
          </div>
        </div>
      )}

      {/* Filtros globales */}
      <section
        aria-label="Filtros de métricas"
        className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex flex-wrap items-center gap-3"
      >
        <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-lg">
          {(['Todas', ...BRANDS] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrandFilter(b)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                brandFilter === b
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              {b === 'Todas' ? 'Ambas marcas' : b}
            </button>
          ))}
        </div>

        <select
          aria-label="Filtrar por segmento"
          value={segmentFilter}
          onChange={(e) => setSegmentFilter(e.target.value as 'Todos' | Segment)}
          className="px-3 py-2 text-xs font-medium bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg text-[#111111] focus:outline-none focus:border-[#B08A38]"
        >
          <option value="Todos">Todos los segmentos</option>
          {SEGMENTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por sucursal"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value as 'Todas' | Branch)}
          className="px-3 py-2 text-xs font-medium bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg text-[#111111] focus:outline-none focus:border-[#B08A38]"
        >
          <option value="Todas">Todas las sucursales (5)</option>
          {BRANCHES.map((br) => (
            <option key={br} value={br}>
              {br}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar rango de fechas"
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as DatePresetFilter)}
          className="px-3 py-2 text-xs font-medium bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg text-[#111111] focus:outline-none focus:border-[#B08A38]"
        >
          <option value="nov_2026">Noviembre 2026 (Mes actual)</option>
          <option value="last_30d">Últimos 30 días</option>
          <option value="last_90d">Últimos 90 días</option>
          <option value="all">Todo el histórico</option>
        </select>

        <div className="ml-auto flex items-center gap-2 text-xs text-[#5C5953]">
          <button
            type="button"
            onClick={onOpenManualOwl}
            className="px-3 py-2 text-xs font-medium border border-[#E5E0D8] rounded-lg text-[#111111] hover:border-[#B08A38] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Cargar semana Owl
          </button>
        </div>
      </section>

      {/* Alertas simples */}
      {alerts.length > 0 && (
        <section aria-label="Alertas operativas">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-serif text-lg font-semibold text-[#111111]">
              Alertas que requieren atención
            </h2>
            <span className="text-xs text-[#5C5953] tabular-nums">
              {alerts.length} {alerts.length === 1 ? 'alerta activa' : 'alertas activas'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {alerts.map((al) => (
              <div
                key={al.id}
                className={`rounded-xl border p-4 bg-white ${
                  al.severity === 'critical'
                    ? 'border-[#C94A38]/40 bg-[#FDF7F6]'
                    : 'border-[#D9A441]/50 bg-[#FCF9F2]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      al.severity === 'critical' ? 'text-[#B53726]' : 'text-[#8A6A24]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111111] leading-snug">
                      {al.title}
                    </p>
                    <p className="text-xs text-[#5C5953] mt-1 leading-relaxed">
                      {al.detail}
                    </p>
                    <p className="text-[11px] text-[#7A756B] mt-2">
                      Origen: {al.source}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tarjetas de resumen (8 KPIs) */}
      <section aria-label="Resumen de métricas clave">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Inversión total en pauta"
            value={formatARS(paidTotals.spend)}
            subtext={`Meta + Google Ads · ${filteredCampaigns.length} líneas`}
            origin={`${originLabel(metaSource?.origin || 'ejemplo')} · ${formatDateTimeAR(metaSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Alcance"
            value={formatNumber(paidTotals.reach)}
            subtext={`${formatNumber(paidTotals.impressions)} impresiones`}
            origin={`${originLabel(metaSource?.origin || 'ejemplo')} · ${formatDateTimeAR(metaSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Clics"
            value={formatNumber(paidTotals.clicks)}
            subtext={
              paidTotals.impressions > 0
                ? `CTR ${formatPercent((paidTotals.clicks / paidTotals.impressions) * 100, 2)}`
                : 'Sin impresiones'
            }
            origin={`${originLabel(googleSource?.origin || 'ejemplo')} · ${formatDateTimeAR(googleSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Conversaciones / Leads"
            value={formatNumber(paidTotals.leads)}
            subtext="Mensajes WhatsApp + conversiones"
            origin={`${originLabel(metaSource?.origin || 'ejemplo')} · ${formatDateTimeAR(metaSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Costo por lead (CPL)"
            value={paidTotals.leads > 0 ? formatARS(paidTotals.cpl) : '—'}
            subtext="Promedio ponderado pauta"
            origin={`${originLabel(metaSource?.origin || 'ejemplo')} · ${formatDateTimeAR(metaSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Notas de pedido"
            value={formatNumber(commercialTotals.orders)}
            subtext={`${formatNumber(commercialTotals.appointments)} citas agendadas`}
            origin={`${originLabel('manual_owl')} · ${formatDateTimeAR(owlSource?.lastUpdatedAt)}`}
          />
          <KpiCard
            label="Ticket promedio"
            value={commercialTotals.orders > 0 ? formatARS(commercialTotals.avgTicket) : '—'}
            subtext={`Objetivo: ${formatARS(state.commercialGoals.avgTicketTargetArs)}`}
            origin={`${originLabel('manual_owl')} · ${formatDateTimeAR(owlSource?.lastUpdatedAt)}`}
          />
          <div className="bg-[#111111] text-white border border-[#111111] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#D6D0C4]">Avance contra la meta</span>
                <TrendingUp className="w-4 h-4 text-[#D4B468]" />
              </div>
              <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#D4B468] mt-2">
                {formatPercent(commercialTotals.goalProgress)}
              </p>
              <div className="w-full h-1.5 bg-white/15 rounded-full mt-3 overflow-hidden">
                <div
                  className="h-full bg-[#D4B468] rounded-full transition-all duration-300"
                  style={{width: `${Math.min(100, commercialTotals.goalProgress)}%`}}
                />
              </div>
              <p className="text-xs text-[#D6D0C4] mt-2 tabular-nums">
                {formatNumber(commercialTotals.orders)} /{' '}
                {formatNumber(state.commercialGoals.monthlyOrdersTarget)} notas de pedido
              </p>
            </div>
            <p className="text-[11px] text-[#A8A298] mt-3 pt-2.5 border-t border-white/10">
              CRM Owl · Act. {formatDateTimeAR(owlSource?.lastUpdatedAt)}
            </p>
          </div>
        </div>
      </section>

      {/* Meta Ads vs Google Ads lado a lado */}
      <section aria-label="Comparativa Meta Ads vs Google Ads">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-serif text-xl font-semibold text-[#111111]">
            Meta Ads vs. Google Ads
          </h2>
          <span className="text-xs text-[#5C5953]">
            Comparativa de pauta en el período seleccionado
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Meta Ads */}
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EDE9E1]">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#111111]">
                  Meta Ads (Facebook + Instagram)
                </h3>
                <p className="text-xs text-[#5C5953] mt-0.5">
                  Objetivo principal: conversaciones a WhatsApp ·{' '}
                  {originLabel(metaSource?.origin || 'ejemplo')}
                </p>
              </div>
              <span className="text-[11px] text-[#7A756B] tabular-nums whitespace-nowrap">
                {formatDateTimeAR(metaSource?.lastUpdatedAt)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4">
              <div>
                <span className="text-xs text-[#5C5953]">Inversión</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#111111] mt-1">
                  {formatARS(paidTotals.metaSpend)}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#5C5953]">Conversaciones WA</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#111111] mt-1">
                  {formatNumber(paidTotals.metaLeads)}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#5C5953]">Costo / resultado</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#8A6A24] mt-1">
                  {paidTotals.metaLeads > 0 ? formatARS(paidTotals.metaCpl) : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Google Ads */}
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EDE9E1]">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#111111]">
                  Google Ads (Search &amp; Performance Max)
                </h3>
                <p className="text-xs text-[#5C5953] mt-0.5">
                  Búsquedas de intención directa ·{' '}
                  {originLabel(googleSource?.origin || 'ejemplo')}
                </p>
              </div>
              <span className="text-[11px] text-[#7A756B] tabular-nums whitespace-nowrap">
                {formatDateTimeAR(googleSource?.lastUpdatedAt)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4">
              <div>
                <span className="text-xs text-[#5C5953]">Inversión</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#111111] mt-1">
                  {formatARS(paidTotals.googleSpend)}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#5C5953]">Conversiones</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#111111] mt-1">
                  {formatNumber(paidTotals.googleLeads)}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#5C5953]">Costo / resultado</span>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#8A6A24] mt-1">
                  {paidTotals.googleLeads > 0 ? formatARS(paidTotals.googleCpl) : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gráfico de evolución semanal y mensual */}
      <EvolutionChart campaigns={filteredCampaigns} />

      {/* Tabla de campañas */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EDE9E1]">
          <div>
            <h3 className="font-serif text-xl font-semibold text-[#111111]">
              Detalle de campañas
            </h3>
            <p className="text-xs text-[#5C5953] mt-0.5">
              Filtradas por marca, segmento, sucursal y fecha · Hacé clic en columnas para ordenar
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#7A756B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar campaña o sucursal..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF9F7] border-b border-[#E5E0D8] text-[11px] font-semibold text-[#5C5953]">
                <th className="py-3 px-4">Campaña y origen</th>
                <th className="py-3 px-3">Canal</th>
                <th className="py-3 px-3">Marca · Segmento</th>
                <th className="py-3 px-3">Sucursal</th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                  >
                    Fecha <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('spend')}
                    className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                  >
                    Inversión <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('clicks')}
                    className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                  >
                    Clics <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('leads')}
                    className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                  >
                    Leads <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('cpl')}
                    className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                  >
                    CPL <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE9E1] text-xs">
              {sortedCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#5C5953]">
                    No hay campañas que coincidan con estos filtros.
                  </td>
                </tr>
              ) : (
                sortedCampaigns.map((c) => {
                  const cpl = c.leads > 0 ? c.spend / c.leads : 0;
                  const isHighCpl =
                    paidTotals.cpl > 0 && c.leads >= 5 && cpl > paidTotals.cpl * 1.25;
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF9F7] transition-colors">
                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="font-medium text-[#111111] truncate" title={c.campaignName}>
                          {c.campaignName}
                        </p>
                        <p className="text-[11px] text-[#7A756B] mt-0.5 truncate">
                          {c.sourceLabel}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[#5C5953]">
                        {c.channel === 'meta_ads' ? 'Meta Ads' : 'Google Ads'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[#111111]">
                        {c.brand} <span className="text-[#7A756B]">·</span> {c.segment}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[#5C5953]">
                        {c.branch}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums text-[#5C5953]">
                        {formatShortDate(c.date)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#111111]">
                        {formatARS(c.spend)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5C5953]">
                        {formatNumber(c.clicks)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#111111]">
                        {formatNumber(c.leads)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          isHighCpl ? 'text-[#B53726]' : 'text-[#8A6A24]'
                        }`}
                      >
                        {c.leads > 0 ? formatARS(cpl) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Orgánico: cuentas y mejores posts */}
      <section aria-label="Rendimiento orgánico">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-3">
          <h2 className="font-serif text-xl font-semibold text-[#111111]">
            Redes orgánicas — Instagram y Facebook
          </h2>
          <span className="text-xs text-[#5C5953]">
            {originLabel(igSource?.origin || 'ejemplo')} · Actualizado{' '}
            {formatDateTimeAR(igSource?.lastUpdatedAt)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          {filteredOrganicAccounts.map((acc) => (
            <div
              key={acc.id}
              className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs text-[#5C5953]">
                  {acc.brand} · {acc.network}
                </p>
                <p className="font-semibold text-sm text-[#111111] mt-0.5 truncate">
                  {acc.accountHandle}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-[#EDE9E1]">
                <div>
                  <span className="text-[11px] text-[#5C5953]">Alcance</span>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#111111]">
                    {formatNumber(acc.reach)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-[#5C5953]">Interacciones</span>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#8A6A24]">
                    {formatNumber(acc.interactions)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#7A756B] mt-3 tabular-nums">
                {formatNumber(acc.followers)} seguidores · {originLabel(acc.origin)}
              </p>
            </div>
          ))}
        </div>

        {/* Posts con mejor rendimiento */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrganicPosts.slice(0, 4).map((post) => (
            <div
              key={post.id}
              className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex gap-4 items-stretch"
            >
              <div className="w-24 h-28 rounded-lg overflow-hidden bg-[#111111] shrink-0 flex items-center justify-center">
                {post.thumbnailUrl ? (
                  <img
                    src={post.thumbnailUrl}
                    alt={post.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-serif text-xs text-[#D4B468] px-2 text-center">
                    {post.brand}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C5953]">
                    <span className="truncate">
                      {post.brand} · {post.network} · {post.mediaType}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatShortDate(post.publishedDate)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#111111] mt-1 line-clamp-2">
                    {post.caption}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#EDE9E1] text-xs">
                  <div className="flex items-center gap-3 tabular-nums text-[#111111]">
                    <span>
                      <strong>{formatNumber(post.reach)}</strong> alc.
                    </span>
                    <span>
                      <strong>{formatNumber(post.likes)}</strong> likes
                    </span>
                    <span>
                      <strong>{formatNumber(post.saved)}</strong> guard.
                    </span>
                    <span>
                      <strong>{formatNumber(post.comments)}</strong> com.
                    </span>
                  </div>
                  {isValidSafeUrl(post.permalink) && (
                    <a
                      href={post.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8A6A24] hover:underline"
                    >
                      Ver post <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Google Business Profile por sucursal */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EDE9E1]">
          <div>
            <h3 className="font-serif text-xl font-semibold text-[#111111]">
              Google Business Profile por sucursal
            </h3>
            <p className="text-xs text-[#5C5953] mt-0.5">
              Calificación, reseñas nuevas en 30 días, vistas en Maps/Buscador y acciones de contacto
            </p>
          </div>
          <span className="text-xs text-[#5C5953]">
            {originLabel(gbpSource?.origin || 'ejemplo')} ·{' '}
            {formatDateTimeAR(gbpSource?.lastUpdatedAt)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF9F7] border-b border-[#E5E0D8] text-[11px] font-semibold text-[#5C5953]">
                <th className="py-3 px-4">Sucursal</th>
                <th className="py-3 px-3 text-right">Calificación</th>
                <th className="py-3 px-3 text-right">Reseñas totales</th>
                <th className="py-3 px-3 text-right">Nuevas (30d)</th>
                <th className="py-3 px-3 text-right">Vistas Maps + Search</th>
                <th className="py-3 px-3 text-right">Cómo llegar</th>
                <th className="py-3 px-4 text-right">Llamadas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE9E1] text-xs">
              {filteredGbpBranches.map((g) => (
                <tr key={g.branch} className="hover:bg-[#FAF9F7]">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2 font-medium text-[#111111]">
                      <MapPin className="w-3.5 h-3.5 text-[#B08A38] shrink-0" />
                      <span>{g.branch}</span>
                    </div>
                    {g.latestReviewComment && (
                      <p className="text-[11px] text-[#7A756B] mt-0.5 truncate max-w-[300px]">
                        <MessageCircle className="w-3 h-3 inline mr-1" />
                        “{g.latestReviewComment}”
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-[#111111]">
                    <span className="inline-flex items-center gap-1 justify-end">
                      <Star className="w-3.5 h-3.5 fill-[#B08A38] text-[#B08A38]" />
                      {g.rating.toFixed(1).replace('.', ',')}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5C5953]">
                    {formatNumber(g.totalReviews)}
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold ${
                      g.newReviews30d === 0 ? 'text-[#B53726]' : 'text-[#111111]'
                    }`}
                  >
                    {g.newReviews30d === 0 ? '0 (Sin nuevas)' : `+${g.newReviews30d}`}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#111111]">
                    {formatNumber(g.viewsMaps + g.viewsSearch)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5C5953]">
                    {formatNumber(g.actionsDirections)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#5C5953]">
                    {formatNumber(g.actionsPhone)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

interface KpiCardProps {
  label: string;
  value: string;
  subtext: string;
  origin: string;
}

const KpiCard: React.FC<KpiCardProps> = ({label, value, subtext, origin}) => (
  <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between">
    <div>
      <span className="text-xs text-[#5C5953]">{label}</span>
      <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#111111] mt-2 tracking-tight">
        {value}
      </p>
      <p className="text-xs text-[#5C5953] mt-1.5">{subtext}</p>
    </div>
    <p className="text-[11px] text-[#7A756B] mt-3 pt-2.5 border-t border-[#EDE9E1] truncate">
      {origin}
    </p>
  </div>
);
