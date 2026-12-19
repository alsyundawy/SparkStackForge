import { Code2, Plus, Search, Trash2, Edit3 } from 'lucide-react';
import { useState } from 'react';
import type { VirtualHost, WebEngine } from '../types/stack';
import {
  generateApacheVhostConfig,
  generateNginxVhostConfig,
} from '../utils/stackGenerators';
import {
  validateAbsolutePath,
  validateDomain,
  validatePort,
} from '../utils/validation';
import { PHP_MAJOR_MINOR_OPTIONS } from '../data/defaults';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface VhostsViewProps {
  vhosts: VirtualHost[];
  sslDir: string;
  defaultTld: string;
  onSaveVhost: (vhost: VirtualHost, createDnsRecord: boolean) => void;
  onToggleVhost: (id: string) => void;
  onDeleteVhost: (id: string) => void;
}

const ENGINE_LABELS: Record<WebEngine, string> = {
  nginx: 'Nginx',
  apache: 'Apache',
  proxy: 'Node Proxy',
};

export function VhostsView({
  vhosts,
  sslDir,
  defaultTld,
  onSaveVhost,
  onToggleVhost,
  onDeleteVhost,
}: VhostsViewProps) {
  const [search, setSearch] = useState('');
  const [filterEngine, setFilterEngine] = useState<'all' | WebEngine>('all');
  const [inspectHost, setInspectHost] = useState<VirtualHost | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [domain, setDomain] = useState('');
  const [aliases, setAliases] = useState('');
  const [engine, setEngine] = useState<WebEngine>('nginx');
  const [documentRoot, setDocumentRoot] = useState('/Users/dev/Sites/project/public');
  const [phpVersion, setPhpVersion] = useState('8.6');
  const [proxyPort, setProxyPort] = useState('3001');
  const [sslEnabled, setSslEnabled] = useState(true);
  const [forceHttps, setForceHttps] = useState(true);
  const [http2, setHttp2] = useState(true);
  const [createDns, setCreateDns] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = vhosts.filter((v) => {
    const matchesEngine = filterEngine === 'all' || v.engine === filterEngine;
    const query = search.trim().toLowerCase();
    const matchesQuery =
      !query ||
      v.domain.toLowerCase().includes(query) ||
      v.documentRoot.toLowerCase().includes(query) ||
      v.aliases.some((a) => a.toLowerCase().includes(query));
    return matchesEngine && matchesQuery;
  });

  function openAddModal() {
    setEditingId(null);
    setDomain(`site.${defaultTld}`);
    setAliases('');
    setEngine('nginx');
    setDocumentRoot('/Users/dev/Sites/site/public');
    setPhpVersion('8.6');
    setProxyPort('3001');
    setSslEnabled(true);
    setForceHttps(true);
    setHttp2(true);
    setCreateDns(true);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(host: VirtualHost) {
    setEditingId(host.id);
    setDomain(host.domain);
    setAliases(host.aliases.join(', '));
    setEngine(host.engine);
    setDocumentRoot(host.documentRoot);
    setPhpVersion(host.phpVersion);
    setProxyPort(String(host.proxyTargetPort ?? 3001));
    setSslEnabled(host.sslEnabled);
    setForceHttps(host.forceHttps);
    setHttp2(host.http2);
    setCreateDns(false);
    setFormError(null);
    setModalOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const domainCheck = validateDomain(domain);
    if (!domainCheck.valid) {
      setFormError(domainCheck.error ?? 'Invalid domain.');
      return;
    }

    const normalizedDomain = domain.trim().toLowerCase();
    const duplicate = vhosts.find(
      (v) => v.domain.toLowerCase() === normalizedDomain && v.id !== editingId
    );
    if (duplicate) {
      setFormError(`Virtual host "${normalizedDomain}" already exists.`);
      return;
    }

    if (engine !== 'proxy') {
      const pathCheck = validateAbsolutePath(documentRoot);
      if (!pathCheck.valid) {
        setFormError(pathCheck.error ?? 'Invalid path.');
        return;
      }
    } else {
      const portCheck = validatePort(Number(proxyPort));
      if (!portCheck.valid) {
        setFormError(portCheck.error ?? 'Invalid proxy port.');
        return;
      }
    }

    const parsedAliases = aliases
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);

    for (const alias of parsedAliases) {
      const aliasCheck = validateDomain(alias);
      if (!aliasCheck.valid) {
        setFormError(`Invalid alias "${alias}".`);
        return;
      }
    }

    const nextHost: VirtualHost = {
      id: editingId ?? `vh-${Date.now()}`,
      domain: normalizedDomain,
      aliases: parsedAliases,
      engine,
      documentRoot: documentRoot.trim(),
      phpVersion: engine === 'proxy' ? 'none' : phpVersion,
      proxyTargetPort: engine === 'proxy' ? Number(proxyPort) : undefined,
      sslEnabled,
      forceHttps: sslEnabled && forceHttps,
      http2: sslEnabled && http2,
      enabled: editingId
        ? (vhosts.find((v) => v.id === editingId)?.enabled ?? true)
        : true,
      createdAt: editingId
        ? (vhosts.find((v) => v.id === editingId)?.createdAt ??
          new Date().toISOString().slice(0, 10))
        : new Date().toISOString().slice(0, 10),
    };

    onSaveVhost(nextHost, createDns && !editingId);
    setModalOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Virtual hosts
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Route local domains through Nginx, Apache, or Node.js reverse proxies with automatic config generation.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add virtual host
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter domains or paths..."
            aria-label="Filter virtual hosts"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter by web engine"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start"
        >
          {(['all', 'nginx', 'apache', 'proxy'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filterEngine === tab}
              onClick={() => setFilterEngine(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterEngine === tab
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab === 'all' ? 'All' : ENGINE_LABELS[tab]}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No virtual hosts match your filter
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add a new local domain or clear the search query.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#0A66D6] rounded-lg hover:bg-[#0854B3] transition-colors"
            >
              Add virtual host
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Domain</th>
                  <th className="py-3 px-4">Engine</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">SSL</th>
                  <th className="py-3 px-4">Enabled</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {filtered.map((host) => (
                  <tr
                    key={host.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 min-w-[200px]">
                      <div className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                        {host.domain}
                      </div>
                      {host.aliases.length > 0 && (
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                          {host.aliases.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                      {ENGINE_LABELS[host.engine]}
                      {host.phpVersion !== 'none' && (
                        <span className="text-slate-400"> · PHP {host.phpVersion}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 max-w-[260px] truncate">
                      {host.engine === 'proxy'
                        ? `http://127.0.0.1:${host.proxyTargetPort ?? 3001}`
                        : host.documentRoot}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      <span
                        className={
                          host.sslEnabled
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {host.sslEnabled
                          ? host.http2
                            ? 'HTTPS · HTTP/2'
                            : 'HTTPS'
                          : 'HTTP only'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={host.enabled}
                        aria-label={`Toggle ${host.domain}`}
                        onClick={() => onToggleVhost(host.id)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          host.enabled
                            ? 'bg-[#0A66D6] dark:bg-[#3B82F6]'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            host.enabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectHost(host)}
                          aria-label={`View config for ${host.domain}`}
                          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Code2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(host)}
                          aria-label={`Edit ${host.domain}`}
                          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVhost(host.id)}
                          aria-label={`Delete ${host.domain}`}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit virtual host' : 'Add virtual host'}
        description="Generates Apache or Nginx configuration directives automatically."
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
                Primary domain
              </span>
              <input
                type="text"
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder={`shop.${defaultTld}`}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Server engine
              </span>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as WebEngine)}
                className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="nginx">Nginx</option>
                <option value="apache">Apache HTTP Server</option>
                <option value="proxy">Node.js Reverse Proxy</option>
              </select>
            </label>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Domain aliases (comma separated)
            </span>
            <input
              type="text"
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
              placeholder={`www.shop.${defaultTld}, api.shop.${defaultTld}`}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>

          {engine === 'proxy' ? (
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Upstream Node.js port
              </span>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={proxyPort}
                onChange={(e) => setProxyPort(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block text-sm sm:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Document root
                </span>
                <input
                  type="text"
                  required
                  value={documentRoot}
                  onChange={(e) => setDocumentRoot(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  PHP version
                </span>
                <select
                  value={phpVersion}
                  onChange={(e) => setPhpVersion(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                >
                  {PHP_MAJOR_MINOR_OPTIONS.map((ver) => (
                    <option key={ver} value={ver}>
                      {ver}
                    </option>
                  ))}
                  <option value="none">Static only</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm">
            <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={sslEnabled}
                onChange={(e) => setSslEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Enable HTTPS (Local CA)
            </label>
            <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                disabled={!sslEnabled}
                checked={sslEnabled && forceHttps}
                onChange={(e) => setForceHttps(e.target.checked)}
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Redirect HTTP to HTTPS
            </label>
            <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                disabled={!sslEnabled}
                checked={sslEnabled && http2}
                onChange={(e) => setHttp2(e.target.checked)}
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Enable HTTP/2
            </label>
            {!editingId && (
              <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={createDns}
                  onChange={(e) => setCreateDns(e.target.checked)}
                  className="h-4 w-4 accent-[#0A66D6]"
                />
                Create DNS A record (127.0.0.1)
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors"
            >
              {editingId ? 'Save changes' : 'Create virtual host'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={inspectHost !== null}
        title={inspectHost ? `Generated config for ${inspectHost.domain}` : ''}
        description={
          inspectHost?.engine === 'apache'
            ? 'Apache VirtualHost directive block'
            : 'Nginx server directive block'
        }
        onClose={() => setInspectHost(null)}
        maxWidth="max-w-2xl"
      >
        {inspectHost && (
          <CodeBlock
            title={
              inspectHost.engine === 'apache'
                ? `${inspectHost.domain}.vhost.conf`
                : `${inspectHost.domain}.nginx.conf`
            }
            filename={
              inspectHost.engine === 'apache'
                ? `${inspectHost.domain}.vhost.conf`
                : `${inspectHost.domain}.nginx.conf`
            }
            content={
              inspectHost.engine === 'apache'
                ? generateApacheVhostConfig(inspectHost, sslDir)
                : generateNginxVhostConfig(inspectHost, sslDir)
            }
          />
        )}
      </Modal>
    </div>
  );
}
