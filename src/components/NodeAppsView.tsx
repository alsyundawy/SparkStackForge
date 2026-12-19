import { Play, Plus, RotateCw, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { NodeApp } from '../types/stack';
import { validateAbsolutePath, validatePort } from '../utils/validation';
import { NODE_LTS_OPTIONS } from '../data/defaults';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface NodeAppsViewProps {
  apps: NodeApp[];
  defaultTld: string;
  onAddApp: (app: NodeApp) => void;
  onToggleApp: (id: string) => void;
  onRestartApp: (id: string) => void;
  onDeleteApp: (id: string) => void;
}

export function NodeAppsView({
  apps,
  defaultTld,
  onAddApp,
  onToggleApp,
  onRestartApp,
  onDeleteApp,
}: NodeAppsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(apps[0]?.id ?? '');
  const [name, setName] = useState('');
  const [framework, setFramework] = useState<NodeApp['framework']>('Express');
  const [nodeVersion, setNodeVersion] = useState<string>(NODE_LTS_OPTIONS[0]);
  const [directory, setDirectory] = useState('/Users/dev/Sites/node-app');
  const [entryCommand, setEntryCommand] = useState('npm run start');
  const [port, setPort] = useState('3003');
  const [domain, setDomain] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const selected = apps.find((a) => a.id === selectedId) ?? apps[0];

  function openModal() {
    setName('');
    setFramework('Express');
    setNodeVersion(NODE_LTS_OPTIONS[0]);
    setDirectory('/Users/dev/Sites/service');
    setEntryCommand('node dist/server.js');
    setPort(String(3001 + apps.length));
    setDomain(`node.${defaultTld}`);
    setFormError(null);
    setModalOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError('App name is required.');
      return;
    }
    const pathCheck = validateAbsolutePath(directory);
    if (!pathCheck.valid) {
      setFormError(pathCheck.error ?? 'Invalid directory path.');
      return;
    }
    const portCheck = validatePort(Number(port));
    if (!portCheck.valid) {
      setFormError(portCheck.error ?? 'Invalid port.');
      return;
    }
    onAddApp({
      id: `node-${Date.now()}`,
      name: name.trim(),
      framework,
      nodeVersion,
      directory: directory.trim(),
      entryCommand: entryCommand.trim() || 'node server.js',
      port: Number(port),
      status: 'running',
      domain: domain.trim() || undefined,
      envPairs: [{ key: 'NODE_ENV', value: 'development' }],
    });
    setModalOpen(false);
  }

  const cleanName = selected ? selected.name.replace(/[\r\n\0]/g, '') : '';
  const cleanDomain = selected
    ? (selected.domain ?? 'app.local').replace(/[\r\n\0";]/g, '')
    : 'app.local';
  const proxySnippet = selected
    ? [
        `# Reverse proxy for ${cleanName} (${selected.domain ? cleanDomain : `localhost:${selected.port}`})`,
        'server {',
        '    listen 80;',
        `    server_name ${cleanDomain};`,
        '    location / {',
        `        proxy_pass http://127.0.0.1:${selected.port};`,
        '        proxy_http_version 1.1;',
        '        proxy_set_header Upgrade $http_upgrade;',
        '        proxy_set_header Connection "upgrade";',
        '        proxy_set_header Host $host;',
        '    }',
        '}',
      ].join('\n')
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Node.js applications
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage Node.js LTS 20–26 runtimes side by side and wire them behind Nginx or Apache reverse proxies.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Node.js app
        </button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
        {apps.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No Node.js apps registered
            </p>
            <button
              type="button"
              onClick={openModal}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#0A66D6] rounded-lg"
            >
              Add Node.js app
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Application</th>
                  <th className="py-3 px-4">Runtime</th>
                  <th className="py-3 px-4 text-right">Port</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {apps.map((app) => {
                  const isRunning = app.status === 'running';
                  return (
                    <tr
                      key={app.id}
                      onClick={() => setSelectedId(app.id)}
                      className={`cursor-pointer transition-colors ${
                        selected?.id === app.id
                          ? 'bg-[#0A66D6]/[0.04] dark:bg-[#3B82F6]/[0.08]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3.5 px-5 min-w-[210px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {app.name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {app.framework}
                          {app.domain ? ` · ${app.domain}` : ''}
                        </div>
                      </td>
                      <td
                        className={`py-3.5 px-4 font-mono text-xs whitespace-nowrap ${
                          app.nodeVersion.includes('EOL')
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        v{app.nodeVersion}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {app.port}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium">
                        <span
                          className={
                            isRunning
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {isRunning ? 'Running' : 'Stopped'}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleApp(app.id)}
                            aria-label={`${isRunning ? 'Stop' : 'Start'} ${app.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                            onClick={() => onRestartApp(app.id)}
                            disabled={!isRunning}
                            aria-label={`Restart ${app.name}`}
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteApp(app.id)}
                            aria-label={`Delete ${app.name}`}
                            className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selected.name} configuration
            </h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Working directory</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                  {selected.directory}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Entry command</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
                  {selected.entryCommand}
                </dd>
              </div>
            </dl>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Environment variables
              </h3>
              <ul className="space-y-1 font-mono text-xs text-slate-700 dark:text-slate-300">
                {selected.envPairs.map((pair) => (
                  <li key={pair.key}>
                    <span className="text-slate-500">{pair.key}=</span>
                    {pair.value}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <CodeBlock
            title="Nginx reverse proxy snippet"
            filename={`${selected.name.toLowerCase().replace(/\s+/g, '-')}-proxy.conf`}
            content={proxySnippet}
          />
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Add Node.js application"
        description="Register a managed Node.js process on a local port."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                App name
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Billing Service"
                className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Framework
              </span>
              <select
                value={framework}
                onChange={(e) =>
                  setFramework(e.target.value as NodeApp['framework'])
                }
                className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="Express">Express</option>
                <option value="Next.js">Next.js</option>
                <option value="Fastify">Fastify</option>
                <option value="Vite">Vite</option>
                <option value="NestJS">NestJS</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Directory
              </span>
              <input
                type="text"
                required
                value={directory}
                onChange={(e) => setDirectory(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Port
              </span>
              <input
                type="number"
                required
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Node.js version
              </span>
              <select
                value={nodeVersion}
                onChange={(e) => setNodeVersion(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                {NODE_LTS_OPTIONS.map((ver) => (
                  <option key={ver} value={ver}>
                    {ver}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Local domain (optional)
              </span>
              <input
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Start command
            </span>
            <input
              type="text"
              value={entryCommand}
              onChange={(e) => setEntryCommand(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg"
            >
              Add app
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
