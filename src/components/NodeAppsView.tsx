import { ArrowUpCircle, Play, Plus, RotateCw, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { NodeApp, NodePackageItem, PackageManager } from '../types/stack';
import {
  validateAbsolutePath,
  validateDomain,
  validatePackageName,
  validatePort,
} from '../utils/validation';
import {
  NODE_LTS_OPTIONS,
  NPM_VERSION,
  YARN_VERSION_OPTIONS,
} from '../data/defaults';
import { generatePackageManagerCommand } from '../utils/stackGenerators';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface NodeAppsViewProps {
  apps: NodeApp[];
  defaultTld: string;
  onAddApp: (app: NodeApp) => void;
  onToggleApp: (id: string) => void;
  onRestartApp: (id: string) => void;
  onDeleteApp: (id: string) => void;
  onChangePackageManager: (
    appId: string,
    pm: PackageManager,
    yarnVersion?: string
  ) => void;
  onAddPackage: (appId: string, pkg: NodePackageItem) => void;
  onUpdatePackage: (appId: string, pkgName: string) => void;
  onUpdateAllPackages: (appId: string) => void;
  onRemovePackage: (appId: string, pkgName: string) => void;
}

export function NodeAppsView({
  apps,
  defaultTld,
  onAddApp,
  onToggleApp,
  onRestartApp,
  onDeleteApp,
  onChangePackageManager,
  onAddPackage,
  onUpdatePackage,
  onUpdateAllPackages,
  onRemovePackage,
}: NodeAppsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(apps[0]?.id ?? '');
  const [name, setName] = useState('');
  const [framework, setFramework] = useState<NodeApp['framework']>('Express');
  const [nodeVersion, setNodeVersion] = useState<string>(NODE_LTS_OPTIONS[0]);
  const [packageManager, setPackageManager] = useState<PackageManager>('npm');
  const [directory, setDirectory] = useState('/Users/dev/Sites/node-app');
  const [entryCommand, setEntryCommand] = useState('npm run start');
  const [port, setPort] = useState('3003');
  const [domain, setDomain] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgKind, setNewPkgKind] =
    useState<NodePackageItem['kind']>('dependencies');
  const [pkgError, setPkgError] = useState<string | null>(null);
  const [lastCliCmd, setLastCliCmd] = useState<string | null>(null);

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
    const cleanDomainInput = domain.trim().toLowerCase();
    if (cleanDomainInput) {
      const domainCheck = validateDomain(cleanDomainInput);
      if (!domainCheck.valid) {
        setFormError(domainCheck.error ?? 'Invalid local domain.');
        return;
      }
    }
    onAddApp({
      id: `node-${Date.now()}`,
      name: name.trim(),
      framework,
      nodeVersion,
      packageManager,
      yarnVersion: YARN_VERSION_OPTIONS[0],
      directory: directory.trim(),
      entryCommand:
        entryCommand.trim() ||
        (packageManager === 'yarn' ? 'yarn start' : 'node server.js'),
      port: Number(port),
      status: 'running',
      domain: cleanDomainInput || undefined,
      envPairs: [{ key: 'NODE_ENV', value: 'development' }],
      packages: [],
    });
    setModalOpen(false);
  }

  function handleAddPackageSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) {
      return;
    }
    const check = validatePackageName(newPkgName);
    if (!check.valid) {
      setPkgError(check.error ?? 'Invalid package name.');
      return;
    }
    const clean = newPkgName.trim();
    if (selected.packages.some((p) => p.name === clean)) {
      setPkgError(`Package "${clean}" is already installed.`);
      return;
    }
    onAddPackage(selected.id, {
      name: clean,
      current: 'latest',
      latest: 'latest',
      kind: newPkgKind,
    });
    setLastCliCmd(generatePackageManagerCommand(selected, 'install', clean));
    setNewPkgName('');
    setPkgError(null);
    setPkgModalOpen(false);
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
                      onClick={() => {
                        if (selected?.id !== app.id) {
                          setSelectedId(app.id);
                          setLastCliCmd(null);
                        }
                      }}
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
        <div className="space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Packages & updates — {selected.name}
                </h2>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  npm {NPM_VERSION} · Yarn {selected.yarnVersion ?? YARN_VERSION_OPTIONS[0]} (Corepack)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Package manager"
                  value={selected.packageManager}
                  onChange={(e) => {
                    const nextPm = e.target.value as PackageManager;
                    onChangePackageManager(
                      selected.id,
                      nextPm,
                      selected.yarnVersion ?? YARN_VERSION_OPTIONS[0]
                    );
                    setLastCliCmd(
                      generatePackageManagerCommand(
                        { ...selected, packageManager: nextPm },
                        nextPm === 'yarn' ? 'switch-yarn' : 'update-all'
                      )
                    );
                  }}
                  className="px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21]"
                >
                  <option value="npm">npm ({NPM_VERSION})</option>
                  <option value="yarn">Yarn</option>
                </select>
                {selected.packageManager === 'yarn' && (
                  <select
                    aria-label="Yarn version"
                    value={selected.yarnVersion ?? YARN_VERSION_OPTIONS[0]}
                    onChange={(e) => {
                      const nextYarn = e.target.value;
                      onChangePackageManager(selected.id, 'yarn', nextYarn);
                      setLastCliCmd(
                        generatePackageManagerCommand(
                          { ...selected, packageManager: 'yarn', yarnVersion: nextYarn },
                          'enable-corepack'
                        )
                      );
                    }}
                    className="px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21]"
                  >
                    {YARN_VERSION_OPTIONS.map((yv) => (
                      <option key={yv} value={yv}>
                        Yarn {yv}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onUpdateAllPackages(selected.id);
                    setLastCliCmd(generatePackageManagerCommand(selected, 'update-all'));
                  }}
                  disabled={!selected.packages.some((p) => p.current !== p.latest)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  Update all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPkgError(null);
                    setPkgModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] rounded-md"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add package
                </button>
              </div>
            </div>

            {selected.packages.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No tracked packages yet. Click <strong>Add package</strong> to queue an install command.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#12151B]/60 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5">Package</th>
                      <th className="py-2.5 px-4">Group</th>
                      <th className="py-2.5 px-4">Current</th>
                      <th className="py-2.5 px-4">Latest</th>
                      <th className="py-2.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono">
                    {selected.packages.map((pkg) => {
                      const outdated = pkg.current !== pkg.latest;
                      return (
                        <tr key={pkg.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-slate-100">
                            {pkg.name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 font-sans">
                            {pkg.kind}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {pkg.current}
                          </td>
                          <td
                            className={`py-2.5 px-4 ${
                              outdated
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {pkg.latest}
                          </td>
                          <td className="py-2.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {outdated ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdatePackage(selected.id, pkg.name);
                                    setLastCliCmd(
                                      generatePackageManagerCommand(
                                        selected,
                                        'update',
                                        pkg.name
                                      )
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-sans font-medium rounded border border-slate-200 dark:border-slate-700 text-[#0A66D6] dark:text-blue-400 hover:bg-[#0A66D6]/10"
                                >
                                  <ArrowUpCircle className="h-3 w-3" />
                                  Update
                                </button>
                              ) : (
                                <span className="text-[11px] font-sans text-slate-400 px-2">
                                  Up to date
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemovePackage(selected.id, pkg.name)}
                                aria-label={`Remove package ${pkg.name}`}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#12151B]/50">
              <CodeBlock
                title={`${selected.packageManager === 'yarn' ? 'Yarn' : 'npm'} CLI command`}
                filename={`update-${selected.id}.sh`}
                content={
                  lastCliCmd ?? generatePackageManagerCommand(selected, 'update-all')
                }
              />
            </div>
          </div>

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
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Package manager</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
                    {selected.packageManager === 'yarn'
                      ? `Yarn ${selected.yarnVersion ?? YARN_VERSION_OPTIONS[0]}`
                      : `npm ${NPM_VERSION}`}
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
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Package manager
            </span>
            <select
              value={packageManager}
              onChange={(e) => setPackageManager(e.target.value as PackageManager)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
            >
              <option value="npm">npm ({NPM_VERSION})</option>
              <option value="yarn">Yarn ({YARN_VERSION_OPTIONS[0]} via Corepack)</option>
            </select>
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

      <Modal
        open={pkgModalOpen}
        title={selected ? `Add package (${selected.packageManager})` : 'Add package'}
        description="Validated npm/Yarn package name added to your project command queue."
        onClose={() => setPkgModalOpen(false)}
      >
        <form onSubmit={handleAddPackageSubmit} className="space-y-4">
          {pkgError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {pkgError}
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Package name
            </span>
            <input
              type="text"
              required
              value={newPkgName}
              onChange={(e) => setNewPkgName(e.target.value)}
              placeholder="axios or @types/node"
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Dependency group
            </span>
            <select
              value={newPkgKind}
              onChange={(e) => setNewPkgKind(e.target.value as NodePackageItem['kind'])}
              className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
            >
              <option value="dependencies">dependencies</option>
              <option value="devDependencies">devDependencies</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPkgModalOpen(false)}
              className="px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] rounded-lg"
            >
              Add package
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
