import { CheckCircle2, Code2, Download, Package, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  NODE_LTS_OPTIONS,
  PHP_MAJOR_MINOR_OPTIONS,
  PYTHON_VERSION_OPTIONS,
} from '../data/defaults';
import { SCRIPT_CATALOG } from '../data/scriptCatalog';
import type {
  AppCategory,
  InstalledScript,
  ScriptCatalogItem,
  WebEngine,
} from '../types/stack';
import { generateScriptInstallBash } from '../utils/stackGenerators';
import {
  validateAbsolutePath,
  validateDbIdentifier,
  validateDomain,
} from '../utils/validation';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface AppsCatalogViewProps {
  installed: InstalledScript[];
  defaultTld: string;
  defaultRootPath: string;
  onInstallScript: (payload: {
    script: InstalledScript;
    createDb: boolean;
    sslEnabled: boolean;
    proxyPort?: number;
  }) => void;
  onUninstallScript: (id: string) => void;
}

const CATEGORY_LABELS: Record<'all' | AppCategory, string> = {
  all: 'All',
  cms: 'CMS & LMS',
  framework: 'Frameworks',
  admin: 'AdminLTE & UI',
  ecommerce: 'E-Commerce',
  tool: 'DB & Tools',
};

function runtimeBadge(runtime: ScriptCatalogItem['runtime']): string {
  if (runtime === 'php') return 'PHP 8.1–8.6';
  if (runtime === 'python') return 'Python 3.10–3.15';
  return 'Node.js 20–26 LTS';
}

export function AppsCatalogView({
  installed,
  defaultTld,
  defaultRootPath,
  onInstallScript,
  onUninstallScript,
}: AppsCatalogViewProps) {
  const [category, setCategory] = useState<'all' | AppCategory>('all');
  const [search, setSearch] = useState('');
  const [installTarget, setInstallTarget] = useState<ScriptCatalogItem | null>(null);
  const [inspectScript, setInspectScript] = useState<InstalledScript | null>(null);
  const [domain, setDomain] = useState('');
  const [directory, setDirectory] = useState('');
  const [engine, setEngine] = useState<WebEngine>('nginx');
  const [runtimeVersion, setRuntimeVersion] = useState('8.6');
  const [dbName, setDbName] = useState('');
  const [createDb, setCreateDb] = useState(true);
  const [sslEnabled, setSslEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SCRIPT_CATALOG.filter((item) => {
      const matchCat = category === 'all' || item.category === category;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.runtime.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [category, search]);

  function openInstall(item: ScriptCatalogItem) {
    setInstallTarget(item);
    setDomain(`${item.id}.${defaultTld}`);
    setDirectory(`${defaultRootPath.replace(/\/+$/, '')}/${item.id}`);
    setEngine(item.runtime === 'php' ? 'nginx' : 'proxy');
    setRuntimeVersion(
      item.runtime === 'php'
        ? '8.6'
        : item.runtime === 'python'
          ? PYTHON_VERSION_OPTIONS[0]
          : NODE_LTS_OPTIONS[0]
    );
    setDbName(`${item.id.replace(/[^a-z0-9]/g, '_')}_local`);
    setCreateDb(item.requiresDb);
    setSslEnabled(true);
    setFormError(null);
  }

  function handleConfirmInstall(event: React.FormEvent) {
    event.preventDefault();
    if (!installTarget) {
      return;
    }
    const domainCheck = validateDomain(domain);
    if (!domainCheck.valid) {
      setFormError(domainCheck.error ?? 'Invalid domain.');
      return;
    }
    const pathCheck = validateAbsolutePath(directory);
    if (!pathCheck.valid) {
      setFormError(pathCheck.error ?? 'Invalid directory.');
      return;
    }
    if (installTarget.requiresDb && createDb) {
      const dbCheck = validateDbIdentifier(dbName);
      if (!dbCheck.valid) {
        setFormError(dbCheck.error ?? 'Invalid database name.');
        return;
      }
    }

    const cleanDomain = domain.trim().toLowerCase();
    const cleanDir = directory.trim();
    const cleanDb = installTarget.requiresDb && createDb ? dbName.trim() : undefined;
    const installScript = generateScriptInstallBash(installTarget, {
      domain: cleanDomain,
      directory: cleanDir,
      dbName: cleanDb,
      phpVersion: installTarget.runtime === 'php' ? runtimeVersion : undefined,
      runtimeVersion,
    });

    const record: InstalledScript = {
      id: `app-${Date.now()}`,
      catalogId: installTarget.id,
      name: installTarget.name,
      version: installTarget.version,
      domain: cleanDomain,
      directory: cleanDir,
      engine,
      runtime: installTarget.runtime,
      runtimeVersion,
      dbName: cleanDb,
      installScript,
      installedAt: new Date().toISOString().slice(0, 10),
    };

    onInstallScript({
      script: record,
      createDb: Boolean(cleanDb),
      sslEnabled,
      proxyPort: installTarget.defaultPort,
    });
    setNotice(
      `Provisioned ${installTarget.name} at https://${cleanDomain} (Virtual Host, DNS A record${cleanDb ? `, MySQL DB ${cleanDb}` : ''}, and install script created).`
    );
    setInstallTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Apps & frameworks
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One-click installer scripts for WordPress, Joomla, Drupal, AdminLTE, phpMyAdmin, Laravel, Symfony, CodeIgniter, CakePHP, Python & Node.js.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
          {SCRIPT_CATALOG.length} templates · {installed.length} installed
        </span>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 text-xs rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {installed.length > 0 && (
        <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-semibold text-slate-700 dark:text-slate-200">
            Installed workspaces ({installed.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {installed.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {item.name}{' '}
                        <span className="font-mono text-xs font-normal text-slate-400">
                          v{item.version}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.domain} · {item.runtime} {item.runtimeVersion}
                        {item.dbName ? ` · DB ${item.dbName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectScript(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          Script
                        </button>
                        <button
                          type="button"
                          onClick={() => onUninstallScript(item.id)}
                          aria-label={`Remove ${item.name} (${item.domain})`}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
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
        </section>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search WordPress, AdminLTE, Laravel..."
            aria-label="Search apps and frameworks"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-900 dark:text-slate-100"
          />
        </div>
        <div
          role="tablist"
          aria-label="Filter apps by category"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
        >
          {(
            ['all', 'cms', 'framework', 'admin', 'ecommerce', 'tool'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching templates found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try a different keyword or switch back to all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
            }}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Package className="h-4 w-4 text-[#0A66D6] dark:text-blue-400 shrink-0" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.name}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    v{item.version}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {item.summary}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {runtimeBadge(item.runtime)}
                  {item.requiresDb ? ' · MySQL' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openInstall(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Install
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Install Modal */}
      <Modal
        open={installTarget !== null}
        title={installTarget ? `Install ${installTarget.name} v${installTarget.version}` : ''}
        description="Creates a Virtual Host, DNS A record, optional MySQL database, and ready-to-run macOS installer script."
        onClose={() => setInstallTarget(null)}
        maxWidth="max-w-xl"
      >
        {installTarget && (
          <form onSubmit={handleConfirmInstall} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Local domain
                </span>
                <input
                  type="text"
                  required
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Web server engine
                </span>
                <select
                  value={engine}
                  onChange={(e) => setEngine(e.target.value as WebEngine)}
                  className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="nginx">Nginx</option>
                  <option value="apache">Apache HTTP Server</option>
                  <option value="proxy">Reverse Proxy (Node / Python)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Install directory
                </span>
                <input
                  type="text"
                  required
                  value={directory}
                  onChange={(e) => setDirectory(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {installTarget.runtime === 'php'
                    ? 'PHP version'
                    : installTarget.runtime === 'python'
                      ? 'Python version'
                      : 'Node.js LTS'}
                </span>
                <select
                  value={runtimeVersion}
                  onChange={(e) => setRuntimeVersion(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
                >
                  {(installTarget.runtime === 'php'
                    ? PHP_MAJOR_MINOR_OPTIONS
                    : installTarget.runtime === 'python'
                      ? PYTHON_VERSION_OPTIONS
                      : NODE_LTS_OPTIONS
                  ).map((ver) => (
                    <option key={ver} value={ver}>
                      {ver}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {installTarget.requiresDb && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <label className="block text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    MySQL database name
                  </span>
                  <input
                    type="text"
                    disabled={!createDb}
                    value={dbName}
                    onChange={(e) => setDbName(e.target.value)}
                    className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] disabled:opacity-50"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 py-2">
                  <input
                    type="checkbox"
                    checked={createDb}
                    onChange={(e) => setCreateDb(e.target.checked)}
                    className="h-4 w-4 accent-[#0A66D6]"
                  />
                  Auto-create MySQL database
                </label>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={sslEnabled}
                onChange={(e) => setSslEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Enable macOS Local SSL (397-day certificate)
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setInstallTarget(null)}
                className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] rounded-lg"
              >
                <Download className="h-4 w-4" />
                Provision & generate script
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={inspectScript !== null}
        title={inspectScript ? `install-${inspectScript.domain}.sh` : ''}
        description="Sanitized bash installer included automatically in your Universal DMG bundle."
        onClose={() => setInspectScript(null)}
        maxWidth="max-w-2xl"
      >
        {inspectScript && (
          <CodeBlock
            title={`scripts/install-${inspectScript.domain}.sh`}
            filename={`install-${inspectScript.domain}.sh`}
            content={inspectScript.installScript}
          />
        )}
      </Modal>
    </div>
  );
}
