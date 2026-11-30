import React, {useMemo, useState} from 'react';
import {Trash2, X} from 'lucide-react';
import type {Branch, Brand, DivoAppState, TeamRole} from '../types';
import {
  BRANCHES,
  BRANDS,
  DIVO_FEM_BRANCHES,
  formatARS,
  formatDateTimeAR,
  formatNumber,
  formatShortDate,
} from '../utils/formatters';

interface ManualOwlModalProps {
  isOpen: boolean;
  state: DivoAppState;
  activeRole: TeamRole;
  onClose: () => void;
  onSaveEntry: (entry: {
    weekStart: string;
    branch: Branch;
    brand: Brand;
    notasDePedido: number;
    facturacionArs: number;
    citasAgendadas: number;
    loadedBy: string;
    notes?: string;
  }) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onUpdateGoals: (monthlyOrdersTarget: number, avgTicketTargetArs: number) => Promise<void>;
}

export const ManualOwlModal: React.FC<ManualOwlModalProps> = ({
  isOpen,
  state,
  activeRole,
  onClose,
  onSaveEntry,
  onDeleteEntry,
  onUpdateGoals,
}) => {
  const [weekStart, setWeekStart] = useState('2026-11-30');
  const [brand, setBrand] = useState<Brand>('Divo Trajes');
  const [branch, setBranch] = useState<Branch>('9 de Julio');
  const [notasDePedido, setNotasDePedido] = useState('');
  const [facturacionArs, setFacturacionArs] = useState('');
  const [citasAgendadas, setCitasAgendadas] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [goalOrders, setGoalOrders] = useState(
    String(state.commercialGoals.monthlyOrdersTarget)
  );
  const [goalTicket, setGoalTicket] = useState(
    String(state.commercialGoals.avgTicketTargetArs)
  );

  const availableBranches = useMemo(() => {
    return brand === 'Divo Fem' ? DIVO_FEM_BRANCHES : BRANCHES;
  }, [brand]);

  if (!isOpen) return null;

  const handleBrandChange = (nextBrand: Brand) => {
    setBrand(nextBrand);
    if (nextBrand === 'Divo Fem' && !DIVO_FEM_BRANCHES.includes(branch)) {
      setBranch('9 de Julio');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const ordersNum = Number(notasDePedido);
    const revNum = Number(facturacionArs);
    const citasNum = Number(citasAgendadas || 0);
    if (!Number.isFinite(ordersNum) || ordersNum < 0 || !Number.isFinite(revNum) || revNum < 0) {
      setError('Ingresá números válidos para notas de pedido y facturación.');
      return;
    }

    setSaving(true);
    try {
      await onSaveEntry({
        weekStart,
        branch,
        brand,
        notasDePedido: ordersNum,
        facturacionArs: revNum,
        citasAgendadas: citasNum,
        loadedBy: activeRole,
        notes: notes.trim() || undefined,
      });
      setNotasDePedido('');
      setFacturacionArs('');
      setCitasAgendadas('');
      setNotes('');
      setSuccessMsg('Carga semanal guardada y compartida con todo el equipo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la carga.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Carga semanal CRM Owl y Facturación"
    >
      <div className="bg-white border border-[#E5E0D8] rounded-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EDE9E1]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#111111]">
              Carga semanal · CRM Owl y Facturación
            </h2>
            <p className="text-xs text-[#5C5953] mt-0.5">
              Cargá una vez por semana las notas de pedido, facturación y citas por sucursal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5C5953] hover:text-[#111111] rounded-lg cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <form onSubmit={handleSubmit} className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-5 space-y-4">
            <h3 className="font-serif text-base font-semibold text-[#111111]">
              Nueva carga semanal
            </h3>

            {error && (
              <div className="text-xs text-[#B53726] bg-[#FDF7F6] border border-[#C94A38]/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="text-xs text-[#1E5E3A] bg-[#F2F9F4] border border-[#1E5E3A]/30 rounded-lg px-3 py-2">
                {successMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Semana (lunes de inicio)
                </label>
                <input
                  type="date"
                  value={weekStart}
                  onChange={(e) => setWeekStart(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Marca
                </label>
                <select
                  value={brand}
                  onChange={(e) => handleBrandChange(e.target.value as Brand)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                >
                  {BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Sucursal {brand === 'Divo Fem' && '(9 de Julio y Villa María)'}
                </label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value as Branch)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                >
                  {availableBranches.map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Notas de pedido (Owl)
                </label>
                <input
                  type="number"
                  min={0}
                  value={notasDePedido}
                  onChange={(e) => setNotasDePedido(e.target.value)}
                  placeholder="Ej: 85"
                  required
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Facturación total (ARS)
                </label>
                <input
                  type="number"
                  min={0}
                  value={facturacionArs}
                  onChange={(e) => setFacturacionArs(e.target.value)}
                  placeholder="Ej: 17000000"
                  required
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Citas agendadas
                </label>
                <input
                  type="number"
                  min={0}
                  value={citasAgendadas}
                  onChange={(e) => setCitasAgendadas(e.target.value)}
                  placeholder="Ej: 120"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Observación opcional
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Semana pico de egresados..."
                  maxLength={240}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar carga semanal'}
              </button>
            </div>
          </form>

          {/* Meta mensual editable */}
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Meta mensual de notas de pedido
                </label>
                <input
                  type="number"
                  min={1}
                  value={goalOrders}
                  onChange={(e) => setGoalOrders(e.target.value)}
                  className="w-40 px-3 py-1.5 text-sm font-mono tabular-nums bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C5953] mb-1">
                  Ticket promedio objetivo (ARS)
                </label>
                <input
                  type="number"
                  min={1000}
                  value={goalTicket}
                  onChange={(e) => setGoalTicket(e.target.value)}
                  className="w-44 px-3 py-1.5 text-sm font-mono tabular-nums bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await onUpdateGoals(Number(goalOrders) || 1000, Number(goalTicket) || 200000);
                setSuccessMsg('Meta comercial actualizada.');
              }}
              className="px-4 py-2 text-xs font-medium border border-[#111111] text-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Actualizar metas
            </button>
          </div>

          {/* Historial de cargas */}
          <div className="border border-[#E5E0D8] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#FAF9F7] border-b border-[#E5E0D8] flex items-center justify-between">
              <h3 className="font-serif text-sm font-semibold text-[#111111]">
                Historial compartido de cargas ({state.manualEntries.length})
              </h3>
              <span className="text-[11px] text-[#5C5953]">
                Origen: CRM Owl &amp; Facturación
              </span>
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E5E0D8] text-[11px] text-[#5C5953]">
                    <th className="py-2.5 px-4">Semana</th>
                    <th className="py-2.5 px-3">Marca · Sucursal</th>
                    <th className="py-2.5 px-3 text-right">Notas</th>
                    <th className="py-2.5 px-3 text-right">Facturación</th>
                    <th className="py-2.5 px-3 text-right">Ticket prom.</th>
                    <th className="py-2.5 px-3 text-right">Citas</th>
                    <th className="py-2.5 px-3">Cargado por</th>
                    <th className="py-2.5 px-4 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE9E1]">
                  {state.manualEntries.map((entry) => {
                    const ticket =
                      entry.notasDePedido > 0
                        ? entry.facturacionArs / entry.notasDePedido
                        : 0;
                    return (
                      <tr key={entry.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {formatShortDate(entry.weekStart)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-medium text-[#111111]">{entry.brand}</span>{' '}
                          <span className="text-[#7A756B]">·</span> {entry.branch}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {formatNumber(entry.notasDePedido)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatARS(entry.facturacionArs)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#8A6A24]">
                          {formatARS(ticket)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatNumber(entry.citasAgendadas)}
                        </td>
                        <td className="py-2.5 px-3 text-[#5C5953] whitespace-nowrap">
                          {entry.loadedBy} · {formatDateTimeAR(entry.updatedAt)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            className="p-1 text-[#7A756B] hover:text-[#B53726] cursor-pointer"
                            title="Eliminar registro"
                            aria-label="Eliminar registro semanal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
