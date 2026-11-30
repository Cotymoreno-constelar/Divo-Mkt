import {useCallback, useEffect, useState} from 'react';
import {
  ContentPost,
  ContentStatus,
  DivoAppState,
  TeamRole,
  Branch,
  Brand,
} from './types';
import {MetricsTab} from './components/MetricsTab';
import {ContentTab} from './components/ContentTab';
import {PostModal} from './components/PostModal';
import {ManualOwlModal} from './components/ManualOwlModal';
import {DataSourcesDrawer} from './components/DataSourcesDrawer';
import {formatDateTimeAR} from './utils/formatters';

type MainTab = 'metricas' | 'contenidos';

const ROLES: TeamRole[] = [
  'Dirección de Marketing',
  'Community Manager',
  'Asesora en Línea',
];

export default function App() {
  const [state, setState] = useState<DivoAppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<MainTab>('metricas');
  const [activeRole, setActiveRole] = useState<TeamRole>('Dirección de Marketing');

  // Modals / drawers
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [manualOwlOpen, setManualOwlOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null);
  const [defaultPostDate, setDefaultPostDate] = useState<string | undefined>(undefined);

  // Visitor's connector credentials kept strictly in React session memory
  const [mastermetricsToken, setMastermetricsToken] = useState('');
  const [windsorApiKey, setWindsorApiKey] = useState('');

  const fetchState = useCallback(async () => {
    try {
      const resp = await fetch('/api/state');
      if (!resp.ok) throw new Error('No se pudo cargar el tablero compartido.');
      const data = (await resp.json()) as DivoAppState;
      setState(data);
      setLoadError('');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Error de conexión con el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();

    // Real-time SSE sync so all team members see edits immediately
    const evtSource = new EventSource('/api/events');
    evtSource.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {type?: string};
        if (msg.type === 'state-updated') {
          fetchState();
        }
      } catch {
        // ignore keepalive parse errors
      }
    };
    return () => {
      evtSource.close();
    };
  }, [fetchState]);

  const handleSavePost = async (payload: Partial<ContentPost>, existingId?: string) => {
    const url = existingId ? `/api/posts/${existingId}` : '/api/posts';
    const method = existingId ? 'PATCH' : 'POST';
    const resp = await fetch(url, {
      method,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(json.error || 'No se pudo guardar la publicación.');
    }
    await fetchState();
  };

  const handleMoveStatus = async (postId: string, newStatus: ContentStatus) => {
    const resp = await fetch(`/api/posts/${postId}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({estado: newStatus, updatedBy: activeRole}),
    });
    if (resp.ok) {
      await fetchState();
    }
  };

  const handleDeletePost = async (id: string) => {
    const resp = await fetch(`/api/posts/${id}`, {method: 'DELETE'});
    if (resp.ok) {
      await fetchState();
    }
  };

  const handleSaveManualEntry = async (entry: {
    weekStart: string;
    branch: Branch;
    brand: Brand;
    notasDePedido: number;
    facturacionArs: number;
    citasAgendadas: number;
    loadedBy: string;
    notes?: string;
  }) => {
    const resp = await fetch('/api/manual-entries', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(entry),
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.error || 'Error guardando carga semanal.');
    await fetchState();
  };

  const handleDeleteManualEntry = async (id: string) => {
    const resp = await fetch(`/api/manual-entries/${id}`, {method: 'DELETE'});
    if (resp.ok) {
      await fetchState();
    }
  };

  const handleUpdateGoals = async (
    monthlyOrdersTarget: number,
    avgTicketTargetArs: number
  ) => {
    const resp = await fetch('/api/goals', {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({monthlyOrdersTarget, avgTicketTargetArs}),
    });
    if (resp.ok) {
      await fetchState();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#111111]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E5E0D8]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line serif wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('metricas')}
            className="font-serif text-xl sm:text-2xl font-bold tracking-[0.12em] text-[#111111] whitespace-nowrap shrink-0 cursor-pointer"
          >
            DIVO
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setActiveTab('metricas')}
              className={`py-5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'metricas'
                  ? 'border-[#B08A38] text-[#111111]'
                  : 'border-transparent text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              Métricas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('contenidos')}
              className={`py-5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'contenidos'
                  ? 'border-[#B08A38] text-[#111111]'
                  : 'border-transparent text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              Contenidos
            </button>
            <button
              type="button"
              onClick={() => setManualOwlOpen(true)}
              className="hidden sm:inline-block py-5 text-xs sm:text-sm font-medium border-b-2 border-transparent text-[#5C5953] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Carga semanal Owl
            </button>
            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              className="hidden md:inline-block py-5 text-xs sm:text-sm font-medium border-b-2 border-transparent text-[#5C5953] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fuentes de datos
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'contenidos') {
                  setEditingPost(null);
                  setDefaultPostDate(undefined);
                  setPostModalOpen(true);
                } else {
                  setSourcesOpen(true);
                }
              }}
              className="px-3.5 sm:px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeTab === 'contenidos' ? '+ Nueva publicación' : 'Conectar fuentes'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Workspace Hero & Role Bar (below top bar) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 mb-6 border-b border-[#E5E0D8]">
          <div>
            <p className="text-xs text-[#8A6A24] font-medium">
              Divo Trajes &amp; Divo Fem · Córdoba Capital y Villa María
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#111111] mt-1">
              {activeTab === 'metricas'
                ? 'Tablero de pauta, redes y metas comerciales'
                : 'Planificación editorial y flujo de contenidos'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="role-select" className="text-[#5C5953] whitespace-nowrap">
                Tu rol:
              </label>
              <select
                id="role-select"
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as TeamRole)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#E5E0D8] rounded-lg text-[#111111] focus:outline-none focus:border-[#B08A38]"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {state && (
              <span className="text-[11px] text-[#7A756B] tabular-nums">
                Compartido · Act. {formatDateTimeAR(state.lastModifiedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Mobile quick access for Owl & Sources */}
        <div className="flex sm:hidden items-center gap-2 mb-5">
          <button
            type="button"
            onClick={() => setManualOwlOpen(true)}
            className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-[#E5E0D8] rounded-lg text-[#111111]"
          >
            Carga semanal Owl
          </button>
          <button
            type="button"
            onClick={() => setSourcesOpen(true)}
            className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-[#E5E0D8] rounded-lg text-[#111111]"
          >
            Fuentes / CSV
          </button>
        </div>

        {loading && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-32 bg-white border border-[#E5E0D8] rounded-xl animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && loadError && (
          <div className="bg-[#FDF7F6] border border-[#C94A38]/40 rounded-xl p-6 text-sm text-[#B53726]">
            {loadError}
          </div>
        )}

        {!loading && state && activeTab === 'metricas' && (
          <MetricsTab
            state={state}
            onOpenSources={() => setSourcesOpen(true)}
            onOpenManualOwl={() => setManualOwlOpen(true)}
          />
        )}

        {!loading && state && activeTab === 'contenidos' && (
          <ContentTab
            state={state}
            activeRole={activeRole}
            onMoveStatus={handleMoveStatus}
            onOpenNewPost={(dateStr) => {
              setEditingPost(null);
              setDefaultPostDate(dateStr);
              setPostModalOpen(true);
            }}
            onEditPost={(post) => {
              setEditingPost(post);
              setDefaultPostDate(undefined);
              setPostModalOpen(true);
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#E5E0D8] bg-white mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7A756B]">
          <span>Divo Trajes &amp; Divo Fem · Uso interno de marketing</span>
          <span>
            Sucursales: Ruta 20 · 9 de Julio · San Vicente · Recta Martinolli · Villa María
          </span>
        </div>
      </footer>

      {/* Modals & Drawers */}
      {state && (
        <>
          <PostModal
            isOpen={postModalOpen}
            editingPost={editingPost}
            defaultDate={defaultPostDate}
            organicPosts={state.organicPosts}
            activeRole={activeRole}
            onClose={() => setPostModalOpen(false)}
            onSave={handleSavePost}
            onDelete={handleDeletePost}
          />

          <ManualOwlModal
            isOpen={manualOwlOpen}
            state={state}
            activeRole={activeRole}
            onClose={() => setManualOwlOpen(false)}
            onSaveEntry={handleSaveManualEntry}
            onDeleteEntry={handleDeleteManualEntry}
            onUpdateGoals={handleUpdateGoals}
          />

          <DataSourcesDrawer
            isOpen={sourcesOpen}
            state={state}
            mastermetricsToken={mastermetricsToken}
            onChangeMastermetricsToken={setMastermetricsToken}
            windsorApiKey={windsorApiKey}
            onChangeWindsorApiKey={setWindsorApiKey}
            onClose={() => setSourcesOpen(false)}
            onRefreshState={fetchState}
          />
        </>
      )}
    </div>
  );
}
