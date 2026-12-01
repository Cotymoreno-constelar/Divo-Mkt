import {useCallback, useEffect, useState} from 'react';
import {
  ContentPost,
  ContentStatus,
  DataOrigin,
  DivoAppState,
  TeamRole,
  Branch,
  Brand,
} from './types';
import {createInitialSeedState} from './data/seedData';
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

const LOCAL_CACHE_KEY = 'divo_hub_cache_v1';

function readLocalFallbackState(): DivoAppState {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DivoAppState;
      if (parsed && Array.isArray(parsed.posts) && Array.isArray(parsed.campaigns)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialSeedState();
}

function writeLocalFallbackState(next: DivoAppState): void {
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

async function readJsonSafe(resp: Response): Promise<Record<string, unknown> | null> {
  const text = await resp.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export default function App() {
  const [state, setState] = useState<DivoAppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverOfflineNotice, setServerOfflineNotice] = useState(false);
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

  const fetchState = useCallback(async (attempt = 0): Promise<void> => {
    try {
      const resp = await fetch('/api/state', {cache: 'no-store'});
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || !contentType.includes('application/json')) {
        throw new Error('Respuesta no disponible del servidor compartido.');
      }
      const data = (await resp.json()) as DivoAppState;
      setState(data);
      writeLocalFallbackState(data);
      setServerOfflineNotice(false);
      setLoading(false);
    } catch {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, attempt === 0 ? 500 : 1200));
        return fetchState(attempt + 1);
      }
      setState((prev) => prev || readLocalFallbackState());
      setServerOfflineNotice(true);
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

  const applyLocalMutation = (updater: (prev: DivoAppState) => DivoAppState) => {
    setState((prev) => {
      const base = prev || readLocalFallbackState();
      const next = {...updater(base), lastModifiedAt: new Date().toISOString()};
      writeLocalFallbackState(next);
      return next;
    });
  };

  const handleSavePost = async (payload: Partial<ContentPost>, existingId?: string) => {
    try {
      const url = existingId ? `/api/posts/${existingId}` : '/api/posts';
      const method = existingId ? 'PATCH' : 'POST';
      const resp = await fetch(url, {
        method,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('offline');
      }
      const json = await readJsonSafe(resp);
      if (!json) {
        throw new Error('offline');
      }
      if (!resp.ok) {
        throw new Error(String(json.error || 'No se pudo guardar la publicación.'));
      }
      await fetchState();
    } catch (err) {
      if (err instanceof Error && err.message !== 'offline' && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      applyLocalMutation((prev) => {
        if (existingId) {
          return {
            ...prev,
            posts: prev.posts.map((p) =>
              p.id === existingId
                ? {...p, ...payload, updatedAt: new Date().toISOString()}
                : p
            ),
          };
        }
        const created: ContentPost = {
          id: `post-${Date.now()}`,
          fecha: payload.fecha || '2026-11-30',
          marca: payload.marca || 'Divo Trajes',
          red: payload.red || 'Instagram',
          formato: payload.formato || 'Reel',
          segmento: payload.segmento || 'Egresados',
          titulo: payload.titulo || 'Nueva publicación',
          copy: payload.copy || '',
          linkPieza: payload.linkPieza || '',
          responsable: payload.responsable || activeRole,
          estado: payload.estado || 'Idea',
          linkedMediaId: payload.linkedMediaId,
          updatedAt: new Date().toISOString(),
          updatedBy: activeRole,
        };
        return {...prev, posts: [created, ...prev.posts]};
      });
    }
  };

  const handleMoveStatus = async (postId: string, newStatus: ContentStatus) => {
    try {
      const resp = await fetch(`/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({estado: newStatus, updatedBy: activeRole}),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        await fetchState();
        return;
      }
    } catch {
      // fall through to local update
    }
    applyLocalMutation((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {...p, estado: newStatus, updatedBy: activeRole, updatedAt: new Date().toISOString()}
          : p
      ),
    }));
  };

  const handleDeletePost = async (id: string) => {
    try {
      const resp = await fetch(`/api/posts/${id}`, {method: 'DELETE'});
      if (resp.ok) {
        await fetchState();
        return;
      }
    } catch {
      // fall through
    }
    applyLocalMutation((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== id),
    }));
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
    try {
      const resp = await fetch('/api/manual-entries', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(entry),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await readJsonSafe(resp);
        if (json) {
          if (!resp.ok) throw new Error(String(json.error || 'Error guardando carga semanal.'));
          await fetchState();
          return;
        }
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
    const now = new Date().toISOString();
    applyLocalMutation((prev) => ({
      ...prev,
      manualEntries: [
        {
          id: `man-${Date.now()}`,
          ...entry,
          updatedAt: now,
          origin: 'manual_owl',
        },
        ...prev.manualEntries,
      ],
    }));
  };

  const handleDeleteManualEntry = async (id: string) => {
    try {
      const resp = await fetch(`/api/manual-entries/${id}`, {method: 'DELETE'});
      if (resp.ok) {
        await fetchState();
        return;
      }
    } catch {
      // fall through
    }
    applyLocalMutation((prev) => ({
      ...prev,
      manualEntries: prev.manualEntries.filter((e) => e.id !== id),
    }));
  };

  const handleUpdateGoals = async (
    monthlyOrdersTarget: number,
    avgTicketTargetArs: number
  ) => {
    try {
      const resp = await fetch('/api/goals', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({monthlyOrdersTarget, avgTicketTargetArs}),
      });
      if (resp.ok) {
        await fetchState();
        return;
      }
    } catch {
      // fall through
    }
    applyLocalMutation((prev) => ({
      ...prev,
      commercialGoals: {monthlyOrdersTarget, avgTicketTargetArs},
    }));
  };

  const handleApplyLocalConnectorData = (
    patch: Partial<DivoAppState>,
    sourceUpdates?: Array<{
      id: string;
      origin: DataOrigin;
      count: number;
      fileName?: string;
    }>
  ) => {
    const now = new Date().toISOString();
    applyLocalMutation((prev) => {
      let nextCampaigns = prev.campaigns;
      if (patch.campaigns && patch.campaigns.length > 0) {
        const updatedChannels = new Set(patch.campaigns.map((c) => c.channel));
        nextCampaigns = [
          ...patch.campaigns,
          ...prev.campaigns.filter((c) => !updatedChannels.has(c.channel)),
        ];
      }

      const nextSources = {...prev.sources};
      if (sourceUpdates) {
        for (const su of sourceUpdates) {
          if (nextSources[su.id]) {
            nextSources[su.id] = {
              ...nextSources[su.id],
              origin: su.origin,
              lastUpdatedAt: now,
              recordCount: su.count,
              fileName: su.fileName,
              error: undefined,
            };
          }
        }
      }

      return {
        ...prev,
        ...patch,
        campaigns: nextCampaigns,
        sources: nextSources,
      };
    });
  };

  const handleResetExamples = async () => {
    try {
      const resp = await fetch('/api/reset-examples', {method: 'POST'});
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        await fetchState();
        return;
      }
    } catch {
      // fall through
    }
    const seed = createInitialSeedState();
    applyLocalMutation((prev) => ({
      ...seed,
      posts: prev.posts,
      manualEntries: prev.manualEntries,
    }));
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

        {!loading && serverOfflineNotice && (
          <div className="mb-5 bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5C5953]">
            <span>
              Modo vista previa local: las conexiones en vivo funcionan directo desde tu navegador y tus cambios se guardan localmente.
            </span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchState(0);
              }}
              className="px-3 py-1 font-medium border border-[#E5E0D8] bg-white text-[#111111] rounded-lg hover:border-[#B08A38] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reintentar servidor
            </button>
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
            onApplyLocalData={handleApplyLocalConnectorData}
            onResetExamples={handleResetExamples}
          />
        </>
      )}
    </div>
  );
}
