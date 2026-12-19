import {
  AlertTriangle,
  Play,
  RotateCw,
  Square,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { RUNTIME_SOURCE_OPTIONS } from '../data/defaults';
import {
  MODULAR_SERVICE_IDS,
  type NavSection,
  type PortConflict,
  type RuntimeSource,
  type ServiceId,
  type StackService,
  type StackState,
} from '../types/stack';

interface OverviewViewProps {
  state: StackState;
  conflicts: PortConflict[];
  onToggleService: (id: ServiceId) => void;
  onRestartService: (id: ServiceId) => void;
  onChangeServiceVersion: (id: ServiceId, version: string) => void;
  onChangeServiceSource: (id: ServiceId, source: RuntimeSource) => void;
  onChangeServicePort: (id: ServiceId, port: number) => void;
  onToggleAutoStart: (id: ServiceId) => void;
  onUpdatePhpSettings: (patch: Partial<StackState['phpSettings']>) => void;
  onStartAll: () => void;
  onStopAll: () => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewView({
  state,
  conflicts,
  onToggleService,
  onRestartService,
  onChangeServiceVersion,
  onChangeServiceSource,
  onChangeServicePort,
  onToggleAutoStart,
  onUpdatePhpSettings,
  onStartAll,
  onStopAll,
  onNavigate,
}: OverviewViewProps) {
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('nginx');
  const [editingPortId, setEditingPortId] = useState<ServiceId | null>(null);
  const [portDraft, setPortDraft] = useState('');
  const [portError, setPortError] = useState<string | null>(null);

  const selectedService: StackService =
    state.services.find((s) => s.id === selectedServiceId) ?? state.services[0];

  const runningCount = state.services.filter((s) => s.status === 'running').length;
  const activeVhosts = state.vhosts.filter((v) => v.enabled).length;
  const totalMemory = state.services.reduce((acc, s) => acc + s.memoryMb, 0);
  const validCerts = state.certificates.filter((c) => c.status !== 'revoked').length;

  function beginPortEdit(service: StackService) {
    setEditingPortId(service.id);
    setPortDraft(String(service.port));
    setPortError(null);
  }

  function savePortEdit(serviceId: ServiceId) {
    const parsed = Number(portDraft);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      setPortError('Port must be 1–65535');
      return;
    }
    onChangeServicePort(serviceId, parsed);
    setEditingPortId(null);
    setPortError(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Local stack services
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Unified runtime control for Apache, Nginx, PHP-FPM, Node.js, Python, MySQL, DNS, and Local SSL on macOS 12+.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onStartAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Start all
          </button>
          <button
            type="button"
            onClick={onStopAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:bg-[#171A21] dark:border-slate-700 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="h-3.5 w-3.5" />
            Stop all
          </button>
        </div>
      </div>

      {conflicts.length > 0 && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">Port conflict detected</p>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                {conflicts
                  .map(
                    (c) =>
                      `Port ${c.port}: ${c.services.map((s) => s.name).join(' and ')}`
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const first = conflicts[0].services.find((s) => s.kind === 'service');
              if (first) {
                const baseId = first.id.replace(/-ssl$/, '');
                const target = state.services.find((s) => s.id === baseId);
                if (target) {
                  beginPortEdit(target);
                }
              }
            }}
            className="text-xs font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Edit conflicting port
          </button>
        </div>
      )}

      <section
        aria-label="Stack summary metrics"
        className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden"
      >
        <div className="p-4 lg:p-5 border-b lg:border-b-0 border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Running services
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {runningCount}
            <span className="text-base font-normal text-slate-400">
              {' '}/ {state.services.length}
            </span>
          </p>
        </div>
        <div className="p-4 lg:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active virtual hosts
          </p>
          <button
            type="button"
            onClick={() => onNavigate('vhosts')}
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 hover:text-[#0A66D6] dark:text-slate-100 dark:hover:text-blue-400 transition-colors"
          >
            {activeVhosts}
            <span className="text-base font-normal text-slate-400">
              {' '}/ {state.vhosts.length}
            </span>
          </button>
        </div>
        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Trusted certificates
          </p>
          <button
            type="button"
            onClick={() => onNavigate('ssl')}
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 hover:text-[#0A66D6] dark:text-slate-100 dark:hover:text-blue-400 transition-colors"
          >
            {validCerts}
          </button>
        </div>
        <div className="p-4 lg:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Stack memory usage
          </p>
          <button
            type="button"
            onClick={() => onNavigate('telemetry')}
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 hover:text-[#0A66D6] dark:text-slate-100 dark:hover:text-blue-400 transition-colors"
            title="Open telemetry & diagnostics"
          >
            {totalMemory}
            <span className="text-sm font-normal text-slate-400"> MB</span>
          </button>
        </div>
      </section>

      <section
        aria-label="Service controls"
        className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <th className="py-3 px-5">Service</th>
                <th className="py-3 px-4">State</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4 text-right">Port</th>
                <th className="py-3 px-4 text-right">Memory</th>
                <th className="py-3 px-4">Auto-start</th>
                <th className="py-3 px-5 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {state.services.map((service) => {
                const isSelected = service.id === selectedServiceId;
                const isRunning = service.status === 'running';
                const hasConflict = conflicts.some(
                  (c) =>
                    c.port === service.port ||
                    (service.sslPort && c.port === service.sslPort)
                );

                return (
                  <tr
                    key={service.id}
                    onClick={() => setSelectedServiceId(service.id)}
                    className={`transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0A66D6]/[0.04] dark:bg-[#3B82F6]/[0.08]'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-4 sm:px-5 min-w-[165px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {service.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {service.subtitle}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          hasConflict
                            ? 'text-amber-700 dark:text-amber-400'
                            : isRunning
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {hasConflict
                          ? 'Port conflict'
                          : isRunning
                            ? 'Running'
                            : 'Stopped'}
                      </span>
                    </td>
                    <td
                      className="py-2.5 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Version for ${service.name}`}
                        value={service.version}
                        onChange={(e) =>
                          onChangeServiceVersion(service.id, e.target.value)
                        }
                        className="w-36 font-mono text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-slate-700 dark:text-slate-200"
                      >
                        {service.availableVersions.map((ver) => (
                          <option
                            key={ver}
                            value={ver}
                            className="bg-white dark:bg-[#171A21]"
                          >
                            {ver}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td
                      className="py-2.5 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {MODULAR_SERVICE_IDS.includes(service.id) ? (
                        <select
                          aria-label={`Source for ${service.name}`}
                          value={service.source ?? 'native'}
                          onChange={(e) =>
                            onChangeServiceSource(
                              service.id,
                              e.target.value as RuntimeSource
                            )
                          }
                          className="w-[126px] font-mono text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-slate-700 dark:text-slate-200"
                        >
                          {RUNTIME_SOURCE_OPTIONS.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              className="bg-white dark:bg-[#171A21]"
                            >
                              {opt.shortLabel}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          —
                        </span>
                      )}
                    </td>
                    <td
                      className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {editingPortId === service.id ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              aria-label={`Port number for ${service.name}`}
                              value={portDraft}
                              onChange={(e) => setPortDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  savePortEdit(service.id);
                                }
                                if (e.key === 'Escape') {
                                  setEditingPortId(null);
                                }
                              }}
                              className="w-20 px-2 py-1 text-right font-mono text-xs border border-[#0A66D6] rounded-md bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => savePortEdit(service.id)}
                              className="px-2 py-1 text-xs font-medium text-white bg-[#0A66D6] rounded-md"
                            >
                              Save
                            </button>
                          </div>
                          {portError && (
                            <span className="text-[11px] text-rose-600 dark:text-rose-400">
                              {portError}
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => beginPortEdit(service)}
                          title="Click to edit port"
                          className="text-slate-700 hover:text-[#0A66D6] dark:text-slate-300 dark:hover:text-blue-400 underline decoration-dotted underline-offset-4"
                        >
                          {service.port}
                          {service.sslPort ? ` / ${service.sslPort}` : ''}
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {isRunning && service.memoryMb > 0
                        ? `${service.memoryMb} MB`
                        : '—'}
                    </td>
                    <td
                      className="py-2.5 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-checked={service.autoStart}
                        aria-label={`Auto-start ${service.name}`}
                        onClick={() => onToggleAutoStart(service.id)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          service.autoStart
                            ? 'bg-[#0A66D6] dark:bg-[#3B82F6]'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            service.autoStart ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </td>
                    <td
                      className="py-2.5 px-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleService(service.id)}
                          aria-label={`${isRunning ? 'Stop' : 'Start'} ${service.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          {isRunning ? (
                            <>
                              <Square className="h-3 w-3" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" />
                              Start
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRestartService(service.id)}
                          aria-label={`Restart ${service.name}`}
                          disabled={!isRunning}
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B]">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="h-4 w-4 text-slate-500 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {selectedService.name} logs
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {selectedService.pid ? `PID ${selectedService.pid}` : 'Idle'}
            </span>
          </div>
          <div className="flex-1 p-4 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-white dark:bg-[#12151B] space-y-1.5 overflow-x-auto">
            {selectedService.logLines.map((line, index) => (
              <div key={`${selectedService.id}-${index}`} className="whitespace-pre">
                {line}
              </div>
            ))}
          </div>
          <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {selectedService.configPath}
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              PHP runtime tuning
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Changes sync immediately to <span className="font-mono">php.ini</span>.
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <label className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">Memory limit</span>
                <select
                  value={state.phpSettings.memoryLimit}
                  onChange={(e) =>
                    onUpdatePhpSettings({ memoryLimit: e.target.value })
                  }
                  className="font-mono text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                >
                  <option value="256M">256M</option>
                  <option value="512M">512M</option>
                  <option value="1024M">1024M</option>
                  <option value="2048M">2048M</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">Max upload</span>
                <select
                  value={state.phpSettings.uploadMaxFilesize}
                  onChange={(e) =>
                    onUpdatePhpSettings({
                      uploadMaxFilesize: e.target.value,
                      postMaxSize: e.target.value,
                    })
                  }
                  className="font-mono text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                >
                  <option value="32M">32M</option>
                  <option value="64M">64M</option>
                  <option value="128M">128M</option>
                  <option value="256M">256M</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">OPcache</span>
                <input
                  type="checkbox"
                  checked={state.phpSettings.opcacheEnabled}
                  onChange={(e) =>
                    onUpdatePhpSettings({ opcacheEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0A66D6]"
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">Xdebug</span>
                <input
                  type="checkbox"
                  checked={state.phpSettings.xdebugEnabled}
                  onChange={(e) =>
                    onUpdatePhpSettings({ xdebugEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0A66D6]"
                />
              </label>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('configs')}
            className="w-full py-2 px-4 text-xs font-medium text-[#0A66D6] dark:text-blue-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Inspect generated php.ini
          </button>
        </div>
      </section>
    </div>
  );
}
