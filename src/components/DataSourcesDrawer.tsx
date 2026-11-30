import React, {useState} from 'react';
import {
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Play,
  RefreshCw,
  RotateCcw,
  SearchCode,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {WINDSOR_CONNECTOR_SCHEMAS} from '../data/seedData';
import type {
  Branch,
  Brand,
  DivoAppState,
  MasterMetricsToolInfo,
  Segment,
  WindsorConnectorId,
} from '../types';
import {
  BRANCHES,
  BRANDS,
  formatARS,
  formatDateTimeAR,
  formatNumber,
  originLabel,
} from '../utils/formatters';
import {parseAdsSpreadsheetFile, type ParsedImportRow} from '../utils/fileImport';

interface DataSourcesDrawerProps {
  isOpen: boolean;
  state: DivoAppState;
  mastermetricsToken: string;
  onChangeMastermetricsToken: (token: string) => void;
  windsorApiKey: string;
  onChangeWindsorApiKey: (key: string) => void;
  onClose: () => void;
  onRefreshState: () => Promise<void>;
}

const CONNECTORS_LIST: WindsorConnectorId[] = [
  'facebook',
  'google_ads',
  'instagram',
  'facebook_organic',
  'google_my_business',
];

const SEGMENTS: Segment[] = ['Novios', 'Quinceañeras', 'Egresados', 'Eventos'];

export const DataSourcesDrawer: React.FC<DataSourcesDrawerProps> = ({
  isOpen,
  state,
  mastermetricsToken,
  onChangeMastermetricsToken,
  windsorApiKey,
  onChangeWindsorApiKey,
  onClose,
  onRefreshState,
}) => {
  const [activeMode, setActiveMode] = useState<'mastermetrics' | 'windsor' | 'csv'>(
    'mastermetrics'
  );
  const [datePreset, setDatePreset] = useState('last_30d');
  const [syncingConnector, setSyncingConnector] = useState<string | null>(null);
  const [inspectingConnector, setInspectingConnector] = useState<WindsorConnectorId | null>(null);
  const [inspectedFieldsPreview, setInspectedFieldsPreview] = useState<{
    connector: WindsorConnectorId;
    fields: string[];
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  // Master Metrics MCP state
  const [mmInspecting, setMmInspecting] = useState(false);
  const [mmTools, setMmTools] = useState<MasterMetricsToolInfo[]>([]);
  const [mmSelectedTool, setMmSelectedTool] = useState<string>('');
  const [mmArgsText, setMmArgsText] = useState<string>('{}');
  const [mmTargetChannel, setMmTargetChannel] = useState<
    'auto' | 'meta_ads' | 'google_ads'
  >('auto');
  const [mmRunningTool, setMmRunningTool] = useState(false);
  const [mmLastOutput, setMmLastOutput] = useState<{
    discoveredKeys: string[];
    sampleRows: Array<Record<string, unknown>>;
    rawText?: string;
  } | null>(null);

  // CSV/Excel upload state
  const [uploadChannel, setUploadChannel] = useState<'meta_ads' | 'google_ads'>('meta_ads');
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  if (!isOpen) return null;

  const inspectMasterMetrics = async () => {
    setMmInspecting(true);
    setStatusMessage(null);
    try {
      const resp = await fetch('/api/mastermetrics/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(mastermetricsToken ? {'x-mastermetrics-token': mastermetricsToken} : {}),
        },
        body: JSON.stringify({}),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setStatusMessage({
          type: 'error',
          text: json.error || 'No se pudo conectar con Master Metrics.',
        });
      } else {
        const tools = (json.tools || []) as MasterMetricsToolInfo[];
        setMmTools(tools);
        if (tools.length > 0 && !mmSelectedTool) {
          setMmSelectedTool(tools[0].name);
        }
        setStatusMessage({
          type: 'ok',
          text: `Conexión exitosa con Master Metrics (${json.toolsCount} herramientas descubiertas en vivo).`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error de red conectando con Master Metrics.',
      });
    } finally {
      setMmInspecting(false);
    }
  };

  const runMasterMetricsTool = async (toolNameOverride?: string) => {
    const toolToRun = toolNameOverride || mmSelectedTool;
    if (!toolToRun) return;
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = mmArgsText.trim() ? JSON.parse(mmArgsText) : {};
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Los parámetros deben estar en formato JSON válido (ej: {"date_preset": "last_30d"}).',
      });
      return;
    }

    setMmRunningTool(true);
    setStatusMessage(null);
    try {
      const resp = await fetch('/api/mastermetrics/call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(mastermetricsToken ? {'x-mastermetrics-token': mastermetricsToken} : {}),
        },
        body: JSON.stringify({
          toolName: toolToRun,
          args: parsedArgs,
          targetChannel: mmTargetChannel,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setStatusMessage({
          type: 'error',
          text: json.error || 'Error ejecutando la consulta en Master Metrics.',
        });
      } else {
        setMmLastOutput({
          discoveredKeys: json.discoveredKeys || [],
          sampleRows: json.sampleRows || [],
          rawText:
            (!json.sampleRows || json.sampleRows.length === 0) && json.rawResult
              ? JSON.stringify(json.rawResult, null, 2).slice(0, 1800)
              : undefined,
        });
        setStatusMessage({
          type: 'ok',
          text:
            json.importedCount > 0
              ? `Master Metrics devolvió ${json.rowsCount} filas y se importaron ${json.importedCount} al tablero.`
              : `Consulta "${toolToRun}" completada (${json.rowsCount} filas inspeccionadas).`,
        });
        if (json.importedCount > 0) {
          await onRefreshState();
        }
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error de red ejecutando Master Metrics.',
      });
    } finally {
      setMmRunningTool(false);
    }
  };

  const inspectConnectorFields = async (connector: WindsorConnectorId) => {
    setInspectingConnector(connector);
    setStatusMessage(null);
    try {
      const resp = await fetch(`/api/windsor/fields?connector=${connector}`, {
        headers: windsorApiKey ? {'x-windsor-api-key': windsorApiKey} : {},
      });
      const json = await resp.json();
      if (!resp.ok) {
        setStatusMessage({
          type: 'error',
          text: json.error || 'No se pudieron consultar los campos de Windsor.ai.',
        });
        if (json.verifiedSchema?.verifiedFields) {
          setInspectedFieldsPreview({
            connector,
            fields: json.verifiedSchema.verifiedFields,
          });
        }
      } else {
        const discovered: string[] =
          json.discoveredFields && json.discoveredFields.length > 0
            ? json.discoveredFields
            : json.verifiedSchema?.verifiedFields || [];
        setInspectedFieldsPreview({connector, fields: discovered});
        setStatusMessage({
          type: 'ok',
          text: `Esquema inspeccionado en Windsor.ai (${connector}): ${discovered.length} campos disponibles.`,
        });
        await onRefreshState();
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error de conexión inspeccionando campos.',
      });
    } finally {
      setInspectingConnector(null);
    }
  };

  const syncWindsor = async (connectors: WindsorConnectorId[]) => {
    setSyncingConnector(connectors.length > 1 ? 'all' : connectors[0]);
    setStatusMessage(null);
    try {
      const resp = await fetch('/api/windsor/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(windsorApiKey ? {'x-windsor-api-key': windsorApiKey} : {}),
        },
        body: JSON.stringify({connectors, datePreset}),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setStatusMessage({
          type: 'error',
          text: json.error || 'Error sincronizando con Windsor.ai.',
        });
      } else {
        const summary = Object.entries(
          json.results as Record<string, {ok: boolean; count: number; error?: string}>
        )
          .map(([k, v]) =>
            v.ok ? `${k}: ${v.count} filas` : `${k}: error (${v.error})`
          )
          .join(' · ');
        const anyOk = Object.values(
          json.results as Record<string, {ok: boolean}>
        ).some((r) => r.ok);
        setStatusMessage({
          type: anyOk ? 'ok' : 'error',
          text: summary || 'Sincronización finalizada.',
        });
        await onRefreshState();
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error de red con Windsor.ai.',
      });
    } finally {
      setSyncingConnector(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    try {
      const rows = await parseAdsSpreadsheetFile(file, uploadChannel);
      setParsedRows(rows);
      setUploadedFileName(file.name);
      setStatusMessage({
        type: 'ok',
        text: `Archivo "${file.name}" leído: ${rows.length} filas listas para revisar e importar.`,
      });
    } catch (err) {
      setParsedRows([]);
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo leer el archivo.',
      });
    }
  };

  const confirmCsvImport = async () => {
    if (parsedRows.length === 0) return;
    setImportingCsv(true);
    setStatusMessage(null);
    try {
      const resp = await fetch('/api/import-ads', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          channel: uploadChannel,
          fileName: uploadedFileName,
          rows: parsedRows,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setStatusMessage({type: 'error', text: json.error || 'Error importando datos.'});
      } else {
        setStatusMessage({
          type: 'ok',
          text: `Importadas ${json.importedCount} filas reales en ${uploadChannel === 'meta_ads' ? 'Meta Ads' : 'Google Ads'}.`,
        });
        setParsedRows([]);
        setUploadedFileName('');
        await onRefreshState();
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error guardando importación.',
      });
    } finally {
      setImportingCsv(false);
    }
  };

  const restoreExamples = async () => {
    await fetch('/api/reset-examples', {method: 'POST'});
    await onRefreshState();
    setStatusMessage({
      type: 'ok',
      text: 'Se restauraron los datos de ejemplo en métricas (tu calendario y cargas semanales Owl se mantienen).',
    });
  };

  const activeMmToolObj = mmTools.find((t) => t.name === mmSelectedTool);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Fuentes de datos y conectores"
    >
      <div className="bg-white border-l border-[#E5E0D8] w-full max-w-2xl h-full overflow-y-auto flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EDE9E1] sticky top-0 bg-white z-10">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#111111]">
              Fuentes de datos y conectores
            </h2>
            <p className="text-xs text-[#5C5953] mt-0.5">
              Conectá Master Metrics, Windsor.ai o subí exports CSV/Excel de Meta y Google Ads.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5C5953] hover:text-[#111111] rounded-lg cursor-pointer"
            aria-label="Cerrar panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* Mode selector */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F0EA] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveMode('mastermetrics')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeMode === 'mastermetrics'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4B468]" />
              Master Metrics
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('windsor')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeMode === 'windsor'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Windsor.ai
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('csv')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeMode === 'csv'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5953] hover:text-[#111111]'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Subir CSV / Excel
            </button>
          </div>

          {statusMessage && (
            <div
              className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                statusMessage.type === 'ok'
                  ? 'bg-[#F2F9F4] border-[#1E5E3A]/30 text-[#1E5E3A]'
                  : 'bg-[#FDF7F6] border-[#C94A38]/30 text-[#B53726]'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* Master Metrics Panel */}
          {activeMode === 'mastermetrics' && (
            <div className="space-y-5">
              <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="font-serif text-base font-semibold text-[#111111]">
                    Conector Master Metrics (API / MCP v2)
                  </h3>
                  <p className="text-xs text-[#5C5953] mt-0.5">
                    Endpoint oficial <code className="font-mono">api.mastermetrics.com/api/v2/mcp</code>. Pegá tu Token / API Key de Master Metrics para inspeccionar primero qué herramientas y campos devuelve tu cuenta.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Token Bearer / API Key de Master Metrics
                  </label>
                  <input
                    type="password"
                    value={mastermetricsToken}
                    onChange={(e) => onChangeMastermetricsToken(e.target.value)}
                    placeholder="Pegá tu token de Master Metrics (solo se usa en tu sesión)"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#5C5953]">
                    Paso 1: Inspeccionar el conector para ver esquemas reales sin inventar campos.
                  </span>
                  <button
                    type="button"
                    disabled={mmInspecting}
                    onClick={inspectMasterMetrics}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] disabled:opacity-50 cursor-pointer"
                  >
                    <SearchCode className="w-3.5 h-3.5 text-[#D4B468]" />
                    {mmInspecting
                      ? 'Conectando...'
                      : 'Inspeccionar Master Metrics'}
                  </button>
                </div>
              </div>

              {mmTools.length > 0 && (
                <div className="border border-[#E5E0D8] rounded-xl p-4 bg-white space-y-4">
                  <div>
                    <h4 className="font-serif text-sm font-semibold text-[#111111]">
                      Paso 2: Elegí la herramienta descubierta para consultar e importar datos
                    </h4>
                    <p className="text-[11px] text-[#5C5953] mt-0.5">
                      Se descubrieron {mmTools.length} herramientas en tu cuenta de Master Metrics.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#5C5953] mb-1">
                        Herramienta del conector
                      </label>
                      <select
                        value={mmSelectedTool}
                        onChange={(e) => setMmSelectedTool(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg font-mono"
                      >
                        {mmTools.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#5C5953] mb-1">
                        Destino en el tablero
                      </label>
                      <select
                        value={mmTargetChannel}
                        onChange={(e) =>
                          setMmTargetChannel(
                            e.target.value as 'auto' | 'meta_ads' | 'google_ads'
                          )
                        }
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg"
                      >
                        <option value="auto">Detección automática (Meta / Google)</option>
                        <option value="meta_ads">Forzar Meta Ads</option>
                        <option value="google_ads">Forzar Google Ads</option>
                      </select>
                    </div>
                  </div>

                  {activeMmToolObj?.description && (
                    <p className="text-xs text-[#5C5953] bg-[#FAF9F7] border border-[#EDE9E1] rounded-lg px-3 py-2">
                      {activeMmToolObj.description}
                    </p>
                  )}

                  {activeMmToolObj?.inputSchema && (
                    <div className="text-[11px] font-mono bg-[#111111] text-[#E5E0D8] rounded-lg p-3 overflow-x-auto max-h-40">
                      <p className="text-[#D4B468] mb-1">Esquema de parámetros esperado:</p>
                      <pre className="whitespace-pre-wrap">
                        {JSON.stringify(activeMmToolObj.inputSchema, null, 2)}
                      </pre>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#5C5953] mb-1">
                      Parámetros (JSON)
                    </label>
                    <textarea
                      rows={3}
                      value={mmArgsText}
                      onChange={(e) => setMmArgsText(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={mmRunningTool}
                    onClick={() => runMasterMetricsTool()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 text-[#D4B468]" />
                    {mmRunningTool ? 'Consultando...' : 'Consultar e importar datos'}
                  </button>
                </div>
              )}

              {mmLastOutput && (
                <div className="border border-[#E5E0D8] rounded-xl p-4 bg-[#FAF9F7] space-y-2">
                  <h4 className="font-serif text-sm font-semibold text-[#111111]">
                    Respuesta inspeccionada de Master Metrics
                  </h4>
                  {mmLastOutput.discoveredKeys.length > 0 && (
                    <p className="text-[11px] font-mono text-[#111111] bg-white border border-[#E5E0D8] rounded px-2.5 py-2">
                      Campos reales devueltos: {mmLastOutput.discoveredKeys.join(', ')}
                    </p>
                  )}
                  <pre className="text-[11px] font-mono text-[#5C5953] bg-white border border-[#E5E0D8] rounded p-3 overflow-x-auto max-h-56">
                    {mmLastOutput.sampleRows.length > 0
                      ? JSON.stringify(mmLastOutput.sampleRows.slice(0, 3), null, 2)
                      : mmLastOutput.rawText || 'Sin filas devueltas'}
                  </pre>
                </div>
              )}

              <div className="border border-[#E5E0D8] rounded-xl p-4 bg-white">
                <p className="text-xs font-semibold text-[#111111]">
                  ¿Preferís exportar desde tu tablero de Master Metrics a Google Sheets o Excel?
                </p>
                <p className="text-xs text-[#5C5953] mt-1 leading-relaxed">
                  También podés descargar la tabla desde Master Metrics (o Google Sheets conectado a Master Metrics) en formato <code className="font-mono">.csv</code> o <code className="font-mono">.xlsx</code> y subirla directamente en la pestaña <strong>Subir CSV / Excel</strong> de este mismo panel.
                </p>
              </div>
            </div>
          )}

          {/* Windsor.ai Panel */}
          {activeMode === 'windsor' && (
            <div className="space-y-5">
              <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-[#111111] mb-1">
                      Tu API Key de Windsor.ai
                    </label>
                    <input
                      type="password"
                      value={windsorApiKey}
                      onChange={(e) => onChangeWindsorApiKey(e.target.value)}
                      placeholder="Pegá acá tu api_key de app.windsor.ai (solo se usa en tu sesión)"
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E5E0D8] rounded-lg focus:outline-none focus:border-[#B08A38]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#111111] mb-1">
                      Período
                    </label>
                    <select
                      value={datePreset}
                      onChange={(e) => setDatePreset(e.target.value)}
                      className="px-3 py-2 text-xs bg-white border border-[#E5E0D8] rounded-lg"
                    >
                      <option value="last_7d">Últimos 7 días</option>
                      <option value="last_30d">Últimos 30 días</option>
                      <option value="this_month">Mes actual</option>
                      <option value="last_90d">Últimos 90 días</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-[#5C5953]">
                    Antes de consultar métricas, podés inspeccionar los campos reales que expone cada conector en tu cuenta.
                  </p>
                  <button
                    type="button"
                    disabled={syncingConnector !== null}
                    onClick={() => syncWindsor(CONNECTORS_LIST)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#D4B468] ${
                        syncingConnector === 'all' ? 'animate-spin' : ''
                      }`}
                    />
                    {syncingConnector === 'all'
                      ? 'Sincronizando...'
                      : 'Sincronizar los 5 canales'}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {CONNECTORS_LIST.map((cid) => {
                  const schema = WINDSOR_CONNECTOR_SCHEMAS[cid];
                  const source = state.sources[cid];
                  const isLive = source?.origin === 'windsor_live';

                  return (
                    <div
                      key={cid}
                      className="border border-[#E5E0D8] rounded-xl p-4 bg-white space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-serif text-sm font-semibold text-[#111111]">
                              {schema.label}
                            </h3>
                            {isLive && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5E3A] shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-[#5C5953] mt-0.5">{schema.description}</p>
                        </div>
                        <span className="text-[11px] text-[#7A756B] whitespace-nowrap tabular-nums">
                          {originLabel(source?.origin || 'ejemplo')} ·{' '}
                          {formatDateTimeAR(source?.lastUpdatedAt)}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#5C5953] bg-[#FAF9F7] border border-[#EDE9E1] rounded-lg px-3 py-2 font-mono overflow-x-auto">
                        Campos verificados: {schema.verifiedFields.join(', ')}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => inspectConnectorFields(cid)}
                          disabled={inspectingConnector !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E5E0D8] rounded-lg hover:border-[#B08A38] text-[#111111] cursor-pointer"
                        >
                          <SearchCode className="w-3.5 h-3.5 text-[#8A6A24]" />
                          {inspectingConnector === cid
                            ? 'Inspeccionando...'
                            : 'Inspeccionar campos'}
                        </button>
                        <button
                          type="button"
                          onClick={() => syncWindsor([cid])}
                          disabled={syncingConnector !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F6F1E5] hover:bg-[#EDE4CF] text-[#111111] border border-[#E2D5B5] rounded-lg cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-[#8A6A24] ${
                              syncingConnector === cid ? 'animate-spin' : ''
                            }`}
                          />
                          Sincronizar ahora
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {inspectedFieldsPreview && (
                <div className="bg-[#111111] text-white rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif text-sm font-semibold text-[#D4B468]">
                      Campos detectados para {inspectedFieldsPreview.connector}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setInspectedFieldsPreview(null)}
                      className="text-xs text-[#A8A298] hover:text-white cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-[#E5E0D8] leading-relaxed break-words">
                    {inspectedFieldsPreview.fields.join(', ')}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* CSV / Excel Panel */}
          {activeMode === 'csv' && (
            <div className="space-y-5">
              <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-2">
                    1. Elegí de qué plataforma es el export
                  </label>
                  <div className="inline-flex items-center p-1 bg-[#EDE9E1] rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadChannel('meta_ads');
                        setParsedRows([]);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        uploadChannel === 'meta_ads'
                          ? 'bg-[#111111] text-white'
                          : 'text-[#5C5953]'
                      }`}
                    >
                      Meta Ads (Facebook / Instagram)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadChannel('google_ads');
                        setParsedRows([]);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        uploadChannel === 'google_ads'
                          ? 'bg-[#111111] text-white'
                          : 'text-[#5C5953]'
                      }`}
                    >
                      Google Ads
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-2">
                    2. Subí el archivo CSV o Excel (.xlsx) descargado de Master Metrics, Meta Ads o Google Ads
                  </label>
                  <label className="flex flex-col items-center justify-center border border-dashed border-[#B08A38] bg-white rounded-xl p-6 cursor-pointer hover:bg-[#F6F1E5]/50 transition-colors">
                    <Upload className="w-6 h-6 text-[#8A6A24] mb-2" />
                    <span className="text-xs font-medium text-[#111111]">
                      Seleccionar archivo .csv o .xlsx
                    </span>
                    <span className="text-[11px] text-[#5C5953] mt-1 text-center">
                      Reconoce columnas en español e inglés (Campaña, Importe gastado / Costo, Clics, Conversaciones / Conversiones)
                    </span>
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {parsedRows.length > 0 && (
                <div className="border border-[#E5E0D8] rounded-xl overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-[#FAF9F7] border-b border-[#E5E0D8] flex items-center justify-between gap-2">
                    <div>
                      <h4 className="font-serif text-sm font-semibold text-[#111111]">
                        Vista previa ({parsedRows.length} campañas)
                      </h4>
                      <p className="text-[11px] text-[#5C5953]">
                        Revisá o ajustá Marca, Segmento y Sucursal antes de confirmar.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={importingCsv}
                      onClick={confirmCsvImport}
                      className="px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg hover:bg-[#2B2926] cursor-pointer"
                    >
                      {importingCsv ? 'Importando...' : 'Confirmar e importar'}
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF9F7] border-b border-[#E5E0D8] text-[11px] text-[#5C5953]">
                          <th className="py-2 px-3">Campaña</th>
                          <th className="py-2 px-2">Marca</th>
                          <th className="py-2 px-2">Segmento</th>
                          <th className="py-2 px-2">Sucursal</th>
                          <th className="py-2 px-2 text-right">Inversión</th>
                          <th className="py-2 px-3 text-right">Leads</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDE9E1]">
                        {parsedRows.slice(0, 50).map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 max-w-[180px] truncate" title={row.campaignName}>
                              {row.campaignName}
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={row.brand}
                                onChange={(e) => {
                                  const next = [...parsedRows];
                                  next[idx] = {...row, brand: e.target.value as Brand};
                                  setParsedRows(next);
                                }}
                                className="bg-[#FAF9F7] border border-[#E5E0D8] rounded px-1.5 py-1 text-[11px]"
                              >
                                {BRANDS.map((b) => (
                                  <option key={b} value={b}>
                                    {b}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={row.segment}
                                onChange={(e) => {
                                  const next = [...parsedRows];
                                  next[idx] = {...row, segment: e.target.value as Segment};
                                  setParsedRows(next);
                                }}
                                className="bg-[#FAF9F7] border border-[#E5E0D8] rounded px-1.5 py-1 text-[11px]"
                              >
                                {SEGMENTS.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={row.branch}
                                onChange={(e) => {
                                  const next = [...parsedRows];
                                  next[idx] = {...row, branch: e.target.value as Branch};
                                  setParsedRows(next);
                                }}
                                className="bg-[#FAF9F7] border border-[#E5E0D8] rounded px-1.5 py-1 text-[11px]"
                              >
                                {BRANCHES.map((br) => (
                                  <option key={br} value={br}>
                                    {br}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">
                              {formatARS(row.spend)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatNumber(row.leads)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-[#EDE9E1] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={restoreExamples}
              className="inline-flex items-center gap-1.5 text-xs text-[#5C5953] hover:text-[#111111] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar métricas de ejemplo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
