import React, {useEffect, useState} from 'react';
import {Trash2, X} from 'lucide-react';
import type {
  Brand,
  ContentFormat,
  ContentPost,
  ContentStatus,
  OrganicPostMetric,
  Segment,
  SocialNetwork,
  TeamRole,
} from '../types';
import {BRANDS} from '../utils/formatters';

interface PostModalProps {
  isOpen: boolean;
  editingPost: ContentPost | null;
  defaultDate?: string;
  organicPosts: OrganicPostMetric[];
  activeRole: TeamRole;
  onClose: () => void;
  onSave: (payload: Partial<ContentPost>, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const NETWORKS: SocialNetwork[] = [
  'Instagram',
  'Facebook',
  'TikTok',
  'WhatsApp Estados',
  'Google Business',
];
const FORMATS: ContentFormat[] = ['Reel', 'Carrusel', 'Historia', 'Post'];
const SEGMENTS: Segment[] = ['Novios', 'Quinceañeras', 'Egresados', 'Eventos'];
const STATUSES: ContentStatus[] = [
  'Idea',
  'En diseño',
  'Para aprobar',
  'Aprobado',
  'Publicado',
];
const ROLES: TeamRole[] = [
  'Dirección de Marketing',
  'Community Manager',
  'Asesora en Línea',
];

export const PostModal: React.FC<PostModalProps> = ({
  isOpen,
  editingPost,
  defaultDate,
  organicPosts,
  activeRole,
  onClose,
  onSave,
  onDelete,
}) => {
  const [fecha, setFecha] = useState('2026-11-30');
  const [marca, setMarca] = useState<Brand>('Divo Trajes');
  const [red, setRed] = useState<SocialNetwork>('Instagram');
  const [formato, setFormato] = useState<ContentFormat>('Reel');
  const [segmento, setSegmento] = useState<Segment>('Egresados');
  const [titulo, setTitulo] = useState('');
  const [copy, setCopy] = useState('');
  const [linkPieza, setLinkPieza] = useState('');
  const [responsable, setResponsable] = useState<TeamRole>(activeRole);
  const [estado, setEstado] = useState<ContentStatus>('Idea');
  const [linkedMediaId, setLinkedMediaId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingPost) {
      setFecha(editingPost.fecha);
      setMarca(editingPost.marca);
      setRed(editingPost.red);
      setFormato(editingPost.formato);
      setSegmento(editingPost.segmento);
      setTitulo(editingPost.titulo);
      setCopy(editingPost.copy);
      setLinkPieza(editingPost.linkPieza || '');
      setResponsable(editingPost.responsable);
      setEstado(editingPost.estado);
      setLinkedMediaId(editingPost.linkedMediaId || '');
    } else {
      setFecha(defaultDate || '2026-11-30');
      setMarca('Divo Trajes');
      setRed('Instagram');
      setFormato('Reel');
      setSegmento('Egresados');
      setTitulo('');
      setCopy('');
      setLinkPieza('');
      setResponsable(activeRole);
      setEstado('Idea');
      setLinkedMediaId('');
    }
  }, [isOpen, editingPost, defaultDate, activeRole]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) {
      setError('Ingresá un título corto para identificar la pieza.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          fecha,
          marca,
          red,
          formato,
          segmento,
          titulo: titulo.trim(),
          copy: copy.trim(),
          linkPieza: linkPieza.trim(),
          responsable,
          estado,
          linkedMediaId: linkedMediaId || undefined,
          updatedBy: activeRole,
        },
        editingPost?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la publicación.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingPost ? 'Editar publicación' : 'Nueva publicación'}
    >
      <div className="bg-white border border-[#E5E0D8] rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EDE9E1]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#111111]">
              {editingPost ? 'Editar publicación' : 'Nueva publicación'}
            </h2>
            <p className="text-xs text-[#5C5953] mt-0.5">
              Los cambios se guardan y comparten al instante con todo el equipo de Divo.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="text-xs text-[#B53726] bg-[#FDF7F6] border border-[#C94A38]/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Fecha
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Marca
              </label>
              <select
                value={marca}
                onChange={(e) => setMarca(e.target.value as Brand)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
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
                Red
              </label>
              <select
                value={red}
                onChange={(e) => setRed(e.target.value as SocialNetwork)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                {NETWORKS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Formato
              </label>
              <select
                value={formato}
                onChange={(e) => setFormato(e.target.value as ContentFormat)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Segmento
              </label>
              <select
                value={segmento}
                onChange={(e) => setSegmento(e.target.value as Segment)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                {SEGMENTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Estado
              </label>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value as ContentStatus)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5953] mb-1">
              Título de la pieza
            </label>
            <input
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej: 3 tips para elegir el smoking de novio"
              maxLength={160}
              required
              className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5953] mb-1">
              Copy / Texto de la publicación
            </label>
            <textarea
              rows={3}
              value={copy}
              onChange={(e) => setCopy(e.target.value)}
              placeholder="Texto sugerido, llamado a la acción a WhatsApp o sucursales..."
              maxLength={2200}
              className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Link a la pieza (Drive / Canva / Figma)
              </label>
              <input
                type="url"
                value={linkPieza}
                onChange={(e) => setLinkPieza(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5953] mb-1">
                Responsable
              </label>
              <select
                value={responsable}
                onChange={(e) => setResponsable(e.target.value as TeamRole)}
                className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {estado === 'Publicado' && organicPosts.length > 0 && (
            <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg p-3">
              <label className="block text-xs font-medium text-[#111111] mb-1">
                Vincular con métricas reales del conector (Windsor.ai)
              </label>
              <select
                value={linkedMediaId}
                onChange={(e) => setLinkedMediaId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
              >
                <option value="">Sin vincular</option>
                {organicPosts.map((op) => (
                  <option key={op.mediaId} value={op.mediaId}>
                    {op.brand} · {op.network} ({op.publishedDate}) — {op.caption.slice(0, 55)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#EDE9E1]">
            {editingPost && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  setSaving(true);
                  await onDelete(editingPost.id);
                  setSaving(false);
                  onClose();
                }}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B53726] hover:bg-[#FDF7F6] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Eliminar
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#5C5953] hover:text-[#111111] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Guardando...' : editingPost ? 'Guardar cambios' : 'Crear publicación'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
