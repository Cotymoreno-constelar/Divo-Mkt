import React, {useMemo, useState} from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Kanban,
  Plus,
} from 'lucide-react';
import {KEY_DIVO_DATES} from '../data/seedData';
import type {
  Brand,
  ContentPost,
  ContentStatus,
  DivoAppState,
  OrganicPostMetric,
  SocialNetwork,
  TeamRole,
} from '../types';
import {
  BRANDS,
  formatNumber,
  formatShortDate,
  isValidSafeUrl,
  originLabel,
} from '../utils/formatters';

interface ContentTabProps {
  state: DivoAppState;
  activeRole: TeamRole;
  onMoveStatus: (postId: string, newStatus: ContentStatus) => Promise<void>;
  onOpenNewPost: (defaultDate?: string) => void;
  onEditPost: (post: ContentPost) => void;
}

type ViewMode = 'kanban' | 'month' | 'week';

const STATUS_COLUMNS: ContentStatus[] = [
  'Idea',
  'En diseño',
  'Para aprobar',
  'Aprobado',
  'Publicado',
];

const NETWORKS: SocialNetwork[] = [
  'Instagram',
  'Facebook',
  'TikTok',
  'WhatsApp Estados',
  'Google Business',
];

const MONTHS_FULL_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ContentTab: React.FC<ContentTabProps> = ({
  state,
  onMoveStatus,
  onOpenNewPost,
  onEditPost,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [brandFilter, setBrandFilter] = useState<'Todas' | Brand>('Todas');
  const [networkFilter, setNetworkFilter] = useState<'Todas' | SocialNetwork>('Todas');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date(2026, 10, 30)); // Nov 2026
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ContentStatus | null>(null);

  const organicLookup = useMemo(() => {
    const map = new Map<string, OrganicPostMetric>();
    for (const op of state.organicPosts) {
      map.set(op.mediaId, op);
    }
    return map;
  }, [state.organicPosts]);

  const filteredPosts = useMemo(() => {
    return state.posts.filter((p) => {
      if (brandFilter !== 'Todas' && p.marca !== brandFilter) return false;
      if (networkFilter !== 'Todas' && p.red !== networkFilter) return false;
      return true;
    });
  }, [state.posts, brandFilter, networkFilter]);

  const postsByStatus = useMemo(() => {
    const groups: Record<ContentStatus, ContentPost[]> = {
      Idea: [],
      'En diseño': [],
      'Para aprobar': [],
      Aprobado: [],
      Publicado: [],
    };
    for (const p of filteredPosts) {
      groups[p.estado].push(p);
    }
    for (const st of STATUS_COLUMNS) {
      groups[st].sort((a, b) => a.fecha.localeCompare(b.fecha));
    }
    return groups;
  }, [filteredPosts]);

  // Month grid cells (Monday-first)
  const monthDays = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const first = new Date(year, month, 1);
    const startWeekday = (first.getDay() + 6) % 7; // Mon=0..Sun=6
    const startCell = new Date(year, month, 1 - startWeekday);
    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const c = new Date(startCell);
      c.setDate(startCell.getDate() + i);
      cells.push(c);
    }
    return cells;
  }, [anchorDate]);

  // Week grid cells (Monday-first around anchorDate)
  const weekDays = useMemo(() => {
    const d = new Date(anchorDate);
    const weekday = (d.getDay() + 6) % 7;
    const monday = new Date(d);
    monday.setDate(d.getDate() - weekday);
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const cell = new Date(monday);
      cell.setDate(monday.getDate() + i);
      days.push(cell);
    }
    return days;
  }, [anchorDate]);

  const getKeyEventsForDate = (iso: string) => {
    return KEY_DIVO_DATES.filter((kd) => {
      if (kd.endDateISO) {
        return iso >= kd.dateISO && iso <= kd.endDateISO;
      }
      return iso === kd.dateISO;
    });
  };

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(anchorDate);
    if (viewMode === 'week') {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setAnchorDate(next);
  };

  const jumpToKeyDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    setAnchorDate(new Date(y, (m || 1) - 1, d || 1));
    if (viewMode === 'kanban') {
      setViewMode('month');
    }
  };

  return (
    <div className="space-y-6">
      {/* Fechas clave de Divo */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#111111]">
              Fechas clave de Divo
            </h2>
            <p className="text-xs text-[#5C5953]">
              Hacé clic en una fecha clave para ubicarla en el calendario y planificar piezas con anticipación.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {KEY_DIVO_DATES.map((kd) => (
              <button
                key={kd.id}
                type="button"
                onClick={() => jumpToKeyDate(kd.dateISO)}
                title={kd.description}
                className="px-3 py-1.5 text-xs bg-[#F6F1E5] hover:bg-[#EDE4CF] text-[#111111] border border-[#E2D5B5] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-semibold text-[#8A6A24]">{formatShortDate(kd.dateISO)}</span>
                <span className="mx-1.5 text-[#A89E89]">·</span>
                <span>{kd.title}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Barra de controles */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Vista selector */}
          <div className="inline-flex items-center p-1 bg-[#F3F0EA] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Tablero
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Semanal
            </button>
          </div>

          {/* Marca */}
          <div className="inline-flex items-center p-1 bg-[#F3F0EA] rounded-lg">
            {(['Todas', ...BRANDS] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBrandFilter(b)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  brandFilter === b
                    ? 'bg-white text-[#111111] shadow-xs'
                    : 'text-[#5C5953] hover:text-[#111111]'
                }`}
              >
                {b === 'Todas' ? 'Ambas marcas' : b}
              </button>
            ))}
          </div>

          {/* Red */}
          <select
            aria-label="Filtrar por red social"
            value={networkFilter}
            onChange={(e) => setNetworkFilter(e.target.value as 'Todas' | SocialNetwork)}
            className="px-3 py-2 text-xs font-medium bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg text-[#111111] focus:outline-none focus:border-[#B08A38]"
          >
            <option value="Todas">Todas las redes</option>
            {NETWORKS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          {viewMode !== 'kanban' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                className="p-1.5 border border-[#E5E0D8] rounded-lg hover:border-[#B08A38] cursor-pointer"
                aria-label="Período anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-[#111111] min-w-[130px] text-center whitespace-nowrap">
                {MONTHS_FULL_ES[anchorDate.getMonth()]} {anchorDate.getFullYear()}
              </span>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                className="p-1.5 border border-[#E5E0D8] rounded-lg hover:border-[#B08A38] cursor-pointer"
                aria-label="Período siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenNewPost()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4B468]" />
            Nueva publicación
          </button>
        </div>
      </section>

      {/* Vista Kanban arrastrable */}
      {viewMode === 'kanban' && (
        <section
          aria-label="Tablero de flujo editorial"
          className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start"
        >
          {STATUS_COLUMNS.map((status) => {
            const colPosts = postsByStatus[status];
            const isOver = dragOverCol === status;
            return (
              <div
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(status);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const droppedId = e.dataTransfer.getData('text/plain') || draggedId;
                  if (droppedId) {
                    await onMoveStatus(droppedId, status);
                    setDraggedId(null);
                  }
                }}
                className={`rounded-xl border p-3 min-h-[340px] transition-colors ${
                  isOver
                    ? 'bg-[#F6F1E5] border-[#B08A38]'
                    : 'bg-[#F5F3EE] border-[#E5E0D8]'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-3 mb-3 border-b border-[#E5E0D8]">
                  <h3 className="font-serif text-sm font-semibold text-[#111111]">
                    {status}
                  </h3>
                  <span className="font-mono tabular-nums text-xs text-[#5C5953]">
                    {colPosts.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colPosts.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#7A756B] border border-dashed border-[#D6D0C4] rounded-lg">
                      Arrastrá una pieza acá
                    </div>
                  ) : (
                    colPosts.map((post) => {
                      const matchedMetric = post.linkedMediaId
                        ? organicLookup.get(post.linkedMediaId)
                        : undefined;
                      return (
                        <article
                          key={post.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedId(post.id);
                            e.dataTransfer.setData('text/plain', post.id);
                          }}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverCol(null);
                          }}
                          className="bg-white border border-[#E5E0D8] hover:border-[#B08A38] rounded-xl p-3.5 cursor-grab active:cursor-grabbing transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C5953]">
                            <span className="truncate font-medium text-[#111111]">
                              {post.marca} · {post.red}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatShortDate(post.fecha)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => onEditPost(post)}
                            className="text-left w-full mt-1.5 cursor-pointer group"
                          >
                            <h4 className="text-sm font-semibold text-[#111111] group-hover:text-[#8A6A24] leading-snug">
                              {post.titulo}
                            </h4>
                          </button>

                          <p className="text-[11px] text-[#5C5953] mt-1">
                            {post.formato} · {post.segmento}
                          </p>

                          {post.copy && (
                            <p className="text-xs text-[#5C5953] mt-2 line-clamp-2 leading-relaxed">
                              {post.copy}
                            </p>
                          )}

                          {post.thumbnailUrl && (
                            <div className="mt-2.5 h-24 rounded-lg overflow-hidden bg-[#111111]">
                              <img
                                src={post.thumbnailUrl}
                                alt={post.titulo}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          {/* Métricas reales del conector cuando está Publicado */}
                          {post.estado === 'Publicado' && matchedMetric && (
                            <div className="mt-3 pt-2.5 border-t border-[#EDE9E1] bg-[#FAF9F7] -mx-1 px-2.5 py-2 rounded-lg">
                              <p className="text-[10px] font-semibold text-[#8A6A24]">
                                Métricas · {originLabel(matchedMetric.origin)}
                              </p>
                              <div className="grid grid-cols-3 gap-2 mt-1 text-[11px] tabular-nums text-[#111111]">
                                <span>
                                  <strong>{formatNumber(matchedMetric.reach)}</strong> alc.
                                </span>
                                <span>
                                  <strong>{formatNumber(matchedMetric.likes)}</strong> likes
                                </span>
                                <span>
                                  <strong>{formatNumber(matchedMetric.saved)}</strong> guard.
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="mt-3 pt-2.5 border-t border-[#EDE9E1] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#7A756B] truncate">
                              {post.responsable}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              {isValidSafeUrl(post.linkPieza) && (
                                <a
                                  href={post.linkPieza}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#8A6A24] hover:text-[#111111]"
                                  title="Abrir pieza"
                                  aria-label="Abrir enlace a la pieza"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <select
                                aria-label="Cambiar estado"
                                value={post.estado}
                                onChange={(e) =>
                                  onMoveStatus(post.id, e.target.value as ContentStatus)
                                }
                                className="text-[11px] bg-[#FAF9F7] border border-[#E5E0D8] rounded px-1.5 py-1 text-[#111111]"
                              >
                                {STATUS_COLUMNS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Vista Calendario Mensual */}
      {viewMode === 'month' && (
        <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 bg-[#FAF9F7] border-b border-[#E5E0D8]">
            {WEEKDAYS_ES.map((wd) => (
              <div
                key={wd}
                className="py-2.5 px-2 text-center text-xs font-semibold text-[#5C5953]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#EDE9E1]">
            {monthDays.map((dateObj) => {
              const iso = toIsoDate(dateObj);
              const isCurrentMonth = dateObj.getMonth() === anchorDate.getMonth();
              const dayPosts = filteredPosts.filter((p) => p.fecha === iso);
              const keyEvents = getKeyEventsForDate(iso).filter(
                (kd) => !kd.endDateISO || iso === kd.dateISO
              );

              return (
                <div
                  key={iso}
                  className={`min-h-[118px] p-2 flex flex-col justify-between ${
                    isCurrentMonth ? 'bg-white' : 'bg-[#FAF9F7]/70 text-[#9A948A]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          iso === '2026-11-30'
                            ? 'bg-[#111111] text-[#D4B468] px-1.5 py-0.5 rounded font-semibold'
                            : 'font-medium'
                        }`}
                      >
                        {dateObj.getDate()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenNewPost(iso)}
                        className="text-[#9A948A] hover:text-[#111111] p-0.5 cursor-pointer"
                        title={`Agregar publicación el ${formatShortDate(iso)}`}
                        aria-label={`Agregar publicación el ${formatShortDate(iso)}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {keyEvents.map((ke) => (
                      <div
                        key={ke.id}
                        className="mb-1 px-1.5 py-1 text-[10px] font-medium bg-[#F6F1E5] border border-[#E2D5B5] text-[#8A6A24] rounded truncate"
                        title={`${ke.title}: ${ke.description}`}
                      >
                        {ke.title}
                      </div>
                    ))}

                    <div className="space-y-1">
                      {dayPosts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onEditPost(p)}
                          className="w-full text-left px-1.5 py-1 rounded border border-[#E5E0D8] hover:border-[#B08A38] bg-[#FAF9F7] text-[11px] transition-colors cursor-pointer"
                        >
                          <p className="font-medium text-[#111111] truncate">{p.titulo}</p>
                          <p className="text-[10px] text-[#5C5953] truncate">
                            {p.marca === 'Divo Fem' ? 'Fem' : 'Trajes'} · {p.red} · {p.estado}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Vista Calendario Semanal */}
      {viewMode === 'week' && (
        <section className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((dateObj, idx) => {
            const iso = toIsoDate(dateObj);
            const dayPosts = filteredPosts.filter((p) => p.fecha === iso);
            const keyEvents = getKeyEventsForDate(iso);

            return (
              <div
                key={iso}
                className="bg-white border border-[#E5E0D8] rounded-xl p-3 min-h-[280px] flex flex-col"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#EDE9E1]">
                  <div>
                    <span className="text-[11px] text-[#5C5953] block">
                      {WEEKDAYS_ES[idx]}
                    </span>
                    <span className="font-mono tabular-nums text-sm font-semibold text-[#111111]">
                      {formatShortDate(iso)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNewPost(iso)}
                    className="p-1.5 border border-[#E5E0D8] rounded-lg hover:border-[#B08A38] cursor-pointer"
                    aria-label={`Agregar el ${formatShortDate(iso)}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {keyEvents.map((ke) => (
                  <div
                    key={ke.id}
                    className="mb-2 px-2 py-1.5 text-[11px] bg-[#F6F1E5] border border-[#E2D5B5] text-[#8A6A24] rounded-lg"
                  >
                    <p className="font-semibold leading-tight">{ke.title}</p>
                  </div>
                ))}

                <div className="space-y-2 flex-1">
                  {dayPosts.length === 0 ? (
                    <p className="text-xs text-[#9A948A] py-4 text-center">
                      Sin publicaciones
                    </p>
                  ) : (
                    dayPosts.map((p) => {
                      const matchedMetric = p.linkedMediaId
                        ? organicLookup.get(p.linkedMediaId)
                        : undefined;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onEditPost(p)}
                          className="w-full text-left p-2.5 rounded-lg border border-[#E5E0D8] hover:border-[#B08A38] bg-[#FAF9F7] transition-colors cursor-pointer"
                        >
                          <p className="text-[10px] text-[#5C5953]">
                            {p.marca} · {p.red}
                          </p>
                          <p className="text-xs font-semibold text-[#111111] mt-0.5 leading-snug">
                            {p.titulo}
                          </p>
                          <p className="text-[10px] text-[#8A6A24] mt-1 font-medium">
                            {p.formato} · {p.estado}
                          </p>
                          {p.estado === 'Publicado' && matchedMetric && (
                            <p className="text-[10px] text-[#111111] mt-1 pt-1 border-t border-[#E5E0D8] tabular-nums">
                              {formatNumber(matchedMetric.reach)} alc ·{' '}
                              {formatNumber(matchedMetric.likes)} likes
                            </p>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
