import {
  Download,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { APP_NAME, APP_VERSION } from '../data/defaults';
import type {
  NavSection,
  PortConflict,
  ServiceId,
  StackState,
} from '../types/stack';
import { downloadTextFile } from '../utils/dmgExporter';
import {
  buildTelemetryReportJson,
  captureBrowserTelemetry,
  computeStackTelemetry,
  measureStorageBytes,
  type BrowserTelemetry,
  type TelemetrySample,
  type TelemetrySeverity,
} from '../utils/telemetry';

interface TelemetryViewProps {
  state: StackState;
  conflicts: PortConflict[];
  darkMode: boolean;
  onNavigate: (section: NavSection) => void;
}

type TelemetryTab =
  | 'all'
  | 'runtimes'
  | 'network'
  | 'data'
  | 'browser'
  | 'logs';

const TABS: ReadonlyArray<{ id: TelemetryTab; label: string }> = [
  { id: 'all', label: 'Overview' },
  { id: 'runtimes', label: 'Runtimes & Ports' },
  { id: 'network', label: 'Web, DNS & SSL' },
  { id: 'data', label: 'Database & Packages' },
  { id: 'browser', label: 'Browser & Web Vitals' },
  { id: 'logs', label: 'Logs & Advisories' },
];

const MAX_SAMPLES = 24;

function formatMs(value: number | null): string {
  return value === null ? '—' : `${value} ms`;
}

function severityLabel(severity: TelemetrySeverity): {
  text: string;
  className: string;
} {
  switch (severity) {
    case 'critical':
      return {
        text: 'Critical',
        className: 'text-rose-700 dark:text-rose-400',
      };
    case 'warning':
      return {
        text: 'Warning',
        className: 'text-amber-700 dark:text-amber-400',
      };
    default:
      return {
        text: 'Info',
        className: 'text-slate-600 dark:text-slate-400',
      };
  }
}

function sourceDisplay(source: string): string {
  if (source === 'brew') return 'Homebrew';
  if (source === 'github-pkg') return 'GitHub PKG';
  if (source === 'native') return 'Native';
  return 'Built-in';
}

function SparklineChart({ samples }: { samples: TelemetrySample[] }) {
  const width = 480;
  const height = 112;
  const padX = 8;
  const padY = 14;

  const memValues = samples.map((s) => s.stackMemoryMb);
  const rawMax = Math.max(100, ...memValues);
  const maxVal = Math.ceil(rawMax * 1.18);
  const minVal = 0;

  const points = samples
    .map((sample, idx) => {
      const x =
        samples.length === 1
          ? width / 2
          : padX + (idx / (samples.length - 1)) * (width - padX * 2);
      const y =
        height -
        padY -
        ((sample.stackMemoryMb - minVal) / (maxVal - minVal || 1)) *
          (height - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPoints =
    samples.length > 1
      ? `${padX},${height - padY} ${points} ${width - padX},${height - padY}`
      : '';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
        <span>{maxVal} MB</span>
        <span>
          {samples.length > 0 ? `Latest ${samples[samples.length - 1].stackMemoryMb} MB` : '0 MB'}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-28 block"
        role="img"
        aria-label="Session stack memory allocation trend chart"
      >
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
        />
        {areaPoints && (
          <polygon
            points={areaPoints}
            className="fill-[#0A66D6]/10 dark:fill-[#3B82F6]/15"
          />
        )}
        {samples.length > 1 && (
          <polyline
            fill="none"
            points={points}
            className="stroke-[#0A66D6] dark:stroke-[#3B82F6]"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {samples.map((sample, idx) => {
          const x =
            samples.length === 1
              ? width / 2
              : padX + (idx / (samples.length - 1)) * (width - padX * 2);
          const y =
            height -
            padY -
            ((sample.stackMemoryMb - minVal) / (maxVal - minVal || 1)) *
              (height - padY * 2);
          const isLast = idx === samples.length - 1;
          return (
            <circle
              key={`${sample.timestamp}-${idx}`}
              cx={x}
              cy={y}
              r={isLast ? 3.5 : 2}
              className="fill-[#0A66D6] dark:fill-[#3B82F6]"
            />
          );
        })}
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
        <span>0 MB</span>
        <span>
          {samples.length > 0 ? samples[samples.length - 1].label : '—'}
        </span>
      </div>
    </div>
  );
}

function MeterBar({
  label,
  valueText,
  percent,
  tone = 'blue',
}: {
  label: string;
  valueText: string;
  percent: number;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose';
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const fillClass =
    tone === 'emerald'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : tone === 'amber'
        ? 'bg-amber-500 dark:bg-amber-400'
        : tone === 'rose'
          ? 'bg-rose-600 dark:bg-rose-500'
          : 'bg-[#0A66D6] dark:bg-[#3B82F6]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-slate-600 dark:text-slate-300 truncate">{label}</span>
        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          {valueText}
        </span>
      </div>
      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-opacity duration-200 ${fillClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function TelemetryView({
  state,
  conflicts,
  darkMode,
  onNavigate,
}: TelemetryViewProps) {
  const [activeTab, setActiveTab] = useState<TelemetryTab>('all');
  const [autoSample, setAutoSample] = useState(false);
  const [sampleTick, setSampleTick] = useState(0);
  const [logServiceFilter, setLogServiceFilter] = useState<'all' | ServiceId>('all');
  const [logQuery, setLogQuery] = useState('');
  const [browserMetrics, setBrowserMetrics] = useState<BrowserTelemetry>(() =>
    captureBrowserTelemetry(darkMode)
  );
  const [samples, setSamples] = useState<TelemetrySample[]>(() => {
    const initialMem = state.services.reduce(
      (sum, s) => sum + (s.status === 'running' ? s.memoryMb : 0),
      0
    );
    const initialRunning = state.services.filter((s) => s.status === 'running').length;
    const now = new Date();
    return [
      {
        timestamp: now.toISOString(),
        label: now.toTimeString().slice(0, 8),
        stackMemoryMb: initialMem,
        runningServices: initialRunning,
        jsHeapUsedMb: null,
      },
    ];
  });

  const summary = useMemo(() => {
    const nowMs = Date.now();
    void sampleTick;
    return computeStackTelemetry(state, conflicts, nowMs, measureStorageBytes());
  }, [state, conflicts, sampleTick]);

  const recordSample = useCallback(() => {
    const nextBrowser = captureBrowserTelemetry(darkMode);
    setBrowserMetrics(nextBrowser);
    setSampleTick((t) => t + 1);
    const now = new Date();
    const stackMemoryMb = state.services.reduce(
      (sum, s) => sum + (s.status === 'running' ? s.memoryMb : 0),
      0
    );
    const runningServices = state.services.filter((s) => s.status === 'running').length;
    setSamples((prev) => [
      ...prev.slice(-(MAX_SAMPLES - 1)),
      {
        timestamp: now.toISOString(),
        label: now.toTimeString().slice(0, 8),
        stackMemoryMb,
        runningServices,
        jsHeapUsedMb: nextBrowser.jsHeapUsedMb,
      },
    ]);
  }, [darkMode, state.services]);

  useEffect(() => {
    if (!autoSample) {
      return undefined;
    }
    const timer = window.setInterval(recordSample, 3000);
    return () => window.clearInterval(timer);
  }, [autoSample, recordSample]);

  useEffect(() => {
    setBrowserMetrics((prev) => ({ ...prev, darkMode }));
  }, [darkMode]);

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return summary.logs.filter((entry) => {
      if (logServiceFilter !== 'all' && entry.serviceId !== logServiceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.serviceName.toLowerCase().includes(q) ||
        entry.timestamp.toLowerCase().includes(q)
      );
    });
  }, [summary.logs, logServiceFilter, logQuery]);

  const criticalCount = summary.alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = summary.alerts.filter((a) => a.severity === 'warning').length;

  function handleExportJson() {
    const json = buildTelemetryReportJson(state, summary, browserMetrics);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadTextFile(`${APP_NAME}-telemetry-${APP_VERSION}-${stamp}.json`, json);
  }

  const showRuntimes = activeTab === 'all' || activeTab === 'runtimes';
  const showNetwork = activeTab === 'all' || activeTab === 'network';
  const showData = activeTab === 'all' || activeTab === 'data';
  const showBrowser = activeTab === 'all' || activeTab === 'browser';
  const showLogs = activeTab === 'all' || activeTab === 'logs';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Telemetry &amp; diagnostics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Consolidated inventory across runtimes, ports, TLS/DNS coverage, MySQL, Node.js packages, CI packaging, and live browser performance metrics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoSample((v) => !v)}
            aria-pressed={autoSample}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              autoSample
                ? 'border-[#0A66D6] bg-[#0A66D6]/10 text-[#0A66D6] dark:border-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-blue-400'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#171A21] dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {autoSample ? 'Auto-sample: 3s' : 'Auto-sample: Off'}
          </button>
          <button
            type="button"
            onClick={recordSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:bg-[#171A21] dark:border-slate-700 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sample now
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      <section
        aria-label="Key telemetry indicators"
        className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden"
      >
        <div className="p-4 lg:p-5 border-b lg:border-b-0 border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active services
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.services.running}
            <span className="text-base font-normal text-slate-400">
              {' '}/ {summary.services.total}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.services.autoStartEnabled} auto-start · {summary.ports.activeListeningCount} ports bound
          </p>
        </div>
        <div className="p-4 lg:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Allocated memory
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.services.totalMemoryMb}
            <span className="text-sm font-normal text-slate-400"> MB</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Est. CPU {summary.services.totalCpuPercent.toFixed(1)}% · {samples.length} sample{samples.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            HTTPS host coverage
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.vhosts.httpsCoveragePercent.toFixed(0)}
            <span className="text-sm font-normal text-slate-400">%</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.vhosts.sslEnabled}/{summary.vhosts.total} hosts · {summary.ssl.trustedCount} trusted certs
          </p>
        </div>
        <div className="p-4 lg:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active advisories
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.alerts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {criticalCount} critical · {warningCount} warning
          </p>
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Telemetry categories"
        className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0A66D6]/10 text-[#0A66D6] dark:bg-[#3B82F6]/15 dark:text-blue-400'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {showRuntimes && (
        <section
          aria-label="Runtime memory and session trend"
          className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch"
        >
          <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Service memory allocation
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Configured stack footprint across running services ({sourceDisplay('native')}: {summary.services.sourceBreakdown.native} · {sourceDisplay('brew')}: {summary.services.sourceBreakdown.brew} · {sourceDisplay('github-pkg')}: {summary.services.sourceBreakdown['github-pkg']})
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('overview')}
                className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Manage services
              </button>
            </div>

            <div className="space-y-3">
              {summary.services.memoryRanking.map((item) => (
                <MeterBar
                  key={item.id}
                  label={`${item.name} · ${item.version} · ${sourceDisplay(item.source)}${item.pid ? ` · PID ${item.pid}` : ''}`}
                  valueText={
                    item.status === 'running'
                      ? `${item.memoryMb} MB (${item.sharePercent.toFixed(1)}%)`
                      : 'Stopped'
                  }
                  percent={item.sharePercent}
                  tone={
                    item.status === 'error'
                      ? 'rose'
                      : item.status === 'stopped'
                        ? 'amber'
                        : 'blue'
                  }
                />
              ))}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Session allocation trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Latest {samples.length} of {MAX_SAMPLES} captured snapshots
              </p>
              <div className="mt-4">
                <SparklineChart samples={samples} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">TTFB / FCP</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatMs(browserMetrics.ttfbMs)} · {formatMs(browserMetrics.fcpMs)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">JS heap</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {browserMetrics.jsHeapUsedMb !== null
                    ? `${browserMetrics.jsHeapUsedMb} MB`
                    : 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Storage</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {(browserMetrics.storageBytes / 1024).toFixed(1)} KB
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Active ports</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {summary.ports.activeListeningCount} / {summary.ports.allocations.length}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">DMG target</dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                  macOS {summary.ci.minMacOS}+
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Architecture</dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                  {summary.ci.architectures}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">CI workflows</dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {summary.ci.workflowCount} active
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Notarization</dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                  {summary.ci.notarize ? 'Enabled' : 'Off'}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      {showRuntimes && (
        <section
          aria-label="Port allocation map"
          className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Port allocation map
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.ports.allocations.length} mapped · {summary.ports.conflictCount} conflicts
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-2.5 px-5">Port</th>
                  <th className="py-2.5 px-4">Service / App</th>
                  <th className="py-2.5 px-4">Protocol group</th>
                  <th className="py-2.5 px-5 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {summary.ports.allocations.map((entry) => (
                  <tr key={`${entry.ownerId}-${entry.port}`}>
                    <td className="py-2 px-5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      {entry.port}
                    </td>
                    <td className="py-2 px-4 text-slate-700 dark:text-slate-200">
                      {entry.ownerName}
                    </td>
                    <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {entry.kind === 'ssl'
                        ? 'HTTPS / TLS'
                        : entry.kind === 'node'
                          ? 'Node.js HTTP'
                          : 'Core runtime'}
                    </td>
                    <td
                      className={`py-2 px-5 text-right text-xs font-medium whitespace-nowrap ${
                        entry.conflict
                          ? 'text-rose-700 dark:text-rose-400'
                          : entry.status === 'running'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {entry.conflict
                        ? 'Conflict'
                        : entry.status === 'running'
                          ? 'Listening'
                          : 'Idle'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showNetwork && (
        <section
          aria-label="Web, DNS, and SSL coverage"
          className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch"
        >
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Virtual hosts
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('vhosts')}
                  className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  Open
                </button>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Active / Total</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.vhosts.active} / {summary.vhosts.total}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Nginx · Apache · Proxy</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.vhosts.byEngine.nginx} · {summary.vhosts.byEngine.apache} · {summary.vhosts.byEngine.proxy}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Force HTTPS</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.vhosts.forceHttps}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">HTTP/2 enabled</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.vhosts.http2Enabled}
                  </dd>
                </div>
              </dl>
            </div>
            <MeterBar
              label="SSL-enabled hosts"
              valueText={`${summary.vhosts.httpsCoveragePercent.toFixed(0)}%`}
              percent={summary.vhosts.httpsCoveragePercent}
              tone="emerald"
            />
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  DNS resolver
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('dns')}
                  className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  Open
                </button>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">TLD &amp; wildcard</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100">
                    .{summary.dns.tld} · {summary.dns.wildcardEnabled ? 'Wildcard On' : 'Exact'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Enabled records</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.dns.enabledRecords} / {summary.dns.totalRecords}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">A / AAAA / CNAME / MX / TXT</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.dns.byType.A}/{summary.dns.byType.AAAA}/{summary.dns.byType.CNAME}/{summary.dns.byType.MX}/{summary.dns.byType.TXT}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">Upstreams</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100 truncate">
                    {summary.dns.upstreamServers.join(', ')}
                  </dd>
                </div>
              </dl>
            </div>
            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400">
              Bind {summary.dns.listenAddress} · Cache {summary.dns.cacheSize} entries
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  SSL &amp; Local CA
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('ssl')}
                  className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  Open
                </button>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Root CA Keychain</dt>
                  <dd
                    className={`font-medium ${
                      summary.ssl.rootCaTrusted
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {summary.ssl.rootCaTrusted ? 'Trusted' : 'Untrusted'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Valid / Expiring / Revoked</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.ssl.valid} / {summary.ssl.expiring} / {summary.ssl.revoked}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">Soonest expiry</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                    {summary.ssl.soonestExpiry
                      ? `${summary.ssl.soonestExpiry.commonName} (${summary.ssl.soonestExpiry.daysRemaining}d)`
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              macOS 12+ leaf lifetime cap: 397 days (Apple HT211025)
            </p>
          </div>
        </section>
      )}

      {showData && (
        <section
          aria-label="Database and package inventory"
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch"
        >
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  MySQL storage &amp; auth ({summary.mysql.version})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('mysql')}
                  className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  Open
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Databases</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.mysql.databaseCount} ({summary.mysql.totalSizeMb} MB)
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Tables &amp; sample rows</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.mysql.totalTablesCount} total · {summary.mysql.explorerRowsCount} loaded
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">InnoDB buffer pool</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.mysql.innodbBufferPoolMb} MB
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Bind &amp; connections</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.mysql.bindAddress} · {summary.mysql.maxConnections} max
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Auth plugins</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    SHA-2: {summary.mysql.cachingSha2Users} · Native: {summary.mysql.nativePasswordUsers}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Slow query log</dt>
                  <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                    {summary.mysql.slowQueryLog ? 'Enabled' : 'Disabled'}
                  </dd>
                </div>
              </dl>
            </div>
            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Installed scripts: {summary.apps.installedCount} (PHP: {summary.apps.byRuntime.php} · Node: {summary.apps.byRuntime.node} · Python: {summary.apps.byRuntime.python})
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Node.js apps &amp; package health
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('node')}
                  className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  Open
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {summary.node.runningApps}/{summary.node.totalApps} apps running · npm: {summary.node.npmApps} · Yarn: {summary.node.yarnApps} · {summary.node.totalPackages} tracked packages
              </p>
              {summary.node.outdatedPackages.length === 0 ? (
                <p className="py-4 text-xs text-emerald-700 dark:text-emerald-400">
                  All tracked Node.js packages match their latest recorded versions.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {summary.node.outdatedPackages.map((pkg) => (
                    <li
                      key={`${pkg.appId}-${pkg.name}`}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {pkg.name}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}· {pkg.appName} ({pkg.packageManager})
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                        {pkg.current} → {pkg.latest}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {summary.node.outdatedPackages.length} update{summary.node.outdatedPackages.length === 1 ? '' : 's'} available in local manifest
            </p>
          </div>
        </section>
      )}

      {showBrowser && (
        <section
          aria-label="Live browser and Web Vitals telemetry"
          className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Live browser &amp; Web Vitals telemetry
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Read directly from standard browser Performance, Storage, and Navigator APIs in this tab.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Captured {browserMetrics.capturedAt.slice(11, 19)} UTC
            </span>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#12151B]">
              <dt className="text-slate-500 dark:text-slate-400">TTFB</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMs(browserMetrics.ttfbMs)}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#12151B]">
              <dt className="text-slate-500 dark:text-slate-400">FCP</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMs(browserMetrics.fcpMs)}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#12151B]">
              <dt className="text-slate-500 dark:text-slate-400">DOM Interactive</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMs(browserMetrics.domInteractiveMs)}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#12151B]">
              <dt className="text-slate-500 dark:text-slate-400">Load Event</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMs(browserMetrics.loadEventMs)}
              </dd>
            </div>
          </dl>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Resources loaded</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {browserMetrics.resourceCount} ({browserMetrics.transferSizeKb} KB)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">JS heap (Chromium)</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {browserMetrics.jsHeapUsedMb !== null
                  ? `${browserMetrics.jsHeapUsedMb} / ${browserMetrics.jsHeapLimitMb ?? '—'} MB`
                  : 'Unavailable'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">localStorage footprint</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {(browserMetrics.storageBytes / 1024).toFixed(1)} KB
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Viewport &amp; DPR</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {browserMetrics.viewport} @ {browserMetrics.devicePixelRatio}x
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">CPU logical cores</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {browserMetrics.hardwareConcurrency ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Device memory</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {browserMetrics.deviceMemoryGb !== null
                  ? `${browserMetrics.deviceMemoryGb} GB`
                  : 'Unavailable'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Network &amp; locale</dt>
              <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                {browserMetrics.online ? 'Online' : 'Offline'} · {browserMetrics.language}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Active theme</dt>
              <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                {browserMetrics.darkMode ? 'Dark' : 'Light'} · v{APP_VERSION}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {showLogs && (
        <section
          aria-label="Advisories and unified service logs"
          className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch"
        >
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Diagnostic advisories
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {summary.alerts.length} finding{summary.alerts.length === 1 ? '' : 's'}
              </span>
            </div>
            {summary.alerts.length === 0 ? (
              <p className="p-5 text-sm text-emerald-700 dark:text-emerald-400">
                No configuration warnings or port conflicts detected.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1">
                {summary.alerts.map((alert) => {
                  const sev = severityLabel(alert.severity);
                  return (
                    <li key={alert.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`font-semibold ${sev.className}`}>
                            {sev.text}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {alert.category}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                          {alert.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {alert.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(alert.targetSection)}
                        className="text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 mt-1"
                      >
                        Inspect
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Unified log stream
              </h2>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter logs by service"
                  value={logServiceFilter}
                  onChange={(e) =>
                    setLogServiceFilter(e.target.value as 'all' | ServiceId)
                  }
                  className="font-mono text-xs px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All services</option>
                  {state.services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search logs"
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    placeholder="Filter logs"
                    className="w-32 sm:w-40 pl-7 pr-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>
            <div className="flex-1 max-h-[360px] overflow-y-auto p-4 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-white dark:bg-[#12151B] space-y-1.5">
              {filteredLogs.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  No log entries match the active filter.
                </p>
              ) : (
                filteredLogs.map((entry) => (
                  <div key={entry.id} className="break-words">
                    <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                      {entry.timestamp}
                    </span>{' '}
                    <span className="text-[#0A66D6] dark:text-blue-400">
                      [{entry.serviceId}]
                    </span>{' '}
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Scope note: Runtime memory, ports, logs, MySQL, DNS, SSL, and package figures reflect your configured local SparkStackForge workspace. Browser Performance, JS heap, and storage metrics are read live from this browser session. JSON exports automatically redact sensitive environment variable values.
      </p>
    </div>
  );
}
