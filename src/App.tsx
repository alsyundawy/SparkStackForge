/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HardDriveDownload, Menu, Moon, RotateCcw, Sun } from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { OverviewView } from './components/OverviewView';
import { Sidebar } from './components/Sidebar';

const AppsCatalogView = lazy(() =>
  import('./components/AppsCatalogView').then((m) => ({ default: m.AppsCatalogView }))
);
const ConfigsView = lazy(() =>
  import('./components/ConfigsView').then((m) => ({ default: m.ConfigsView }))
);
const DmgBuilderView = lazy(() =>
  import('./components/DmgBuilderView').then((m) => ({ default: m.DmgBuilderView }))
);
const DnsView = lazy(() =>
  import('./components/DnsView').then((m) => ({ default: m.DnsView }))
);
const MysqlView = lazy(() =>
  import('./components/MysqlView').then((m) => ({ default: m.MysqlView }))
);
const NodeAppsView = lazy(() =>
  import('./components/NodeAppsView').then((m) => ({ default: m.NodeAppsView }))
);
const SslView = lazy(() =>
  import('./components/SslView').then((m) => ({ default: m.SslView }))
);
const TelemetryView = lazy(() =>
  import('./components/TelemetryView').then((m) => ({ default: m.TelemetryView }))
);
const VhostsView = lazy(() =>
  import('./components/VhostsView').then((m) => ({ default: m.VhostsView }))
);
import {
  APP_NAME,
  APP_VERSION,
  DEFAULT_STACK_STATE,
  LEGACY_STORAGE_KEY,
  MYSQL_LEGACY_VERSION_MAP,
  NODE_LEGACY_VERSION_MAP,
  STORAGE_KEY,
  YARN_VERSION_OPTIONS,
  resolveServiceConfigPath,
} from './data/defaults';
import {
  MODULAR_SERVICE_IDS,
  type DnsRecord,
  DmgBuildConfig,
  InstalledScript,
  MysqlColumn,
  MysqlDatabase,
  MysqlTable,
  MysqlUser,
  NavSection,
  NodeApp,
  NodePackageItem,
  PackageManager,
  RuntimeSource,
  ServiceId,
  SslCertificate,
  StackState,
  VirtualHost,
} from './types/stack';
import { MACOS_MAX_LEAF_CERT_DAYS } from './utils/stackGenerators';
import { computeStackTelemetry } from './utils/telemetry';
import { detectPortConflicts } from './utils/validation';

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Services',
  telemetry: 'Telemetry',
  vhosts: 'Virtual Hosts',
  apps: 'Apps & Frameworks',
  dns: 'DNS Resolver',
  ssl: 'SSL & Local CA',
  node: 'Node.js Apps',
  mysql: 'MySQL',
  configs: 'Config Files',
  dmg: 'Universal DMG',
};

function migrateNodeVersion(version: string): string {
  return NODE_LEGACY_VERSION_MAP[version] ?? version;
}

function loadInitialState(): StackState {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STACK_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<StackState>;
    if (!Array.isArray(parsed.services) || !Array.isArray(parsed.vhosts)) {
      return DEFAULT_STACK_STATE;
    }
    const migratedServices = DEFAULT_STACK_STATE.services.map((defSvc) => {
      const saved = parsed.services?.find((s) => s.id === defSvc.id);
      if (!saved) {
        return defSvc;
      }
      const mappedVersion =
        defSvc.id === 'node'
          ? migrateNodeVersion(saved.version)
          : defSvc.id === 'mysql'
            ? (MYSQL_LEGACY_VERSION_MAP[saved.version] ?? saved.version)
            : saved.version;
      const keepVersion = defSvc.availableVersions.includes(mappedVersion)
        ? mappedVersion
        : defSvc.version;
      const validSources: RuntimeSource[] = ['native', 'brew', 'github-pkg'];
      const isModular = MODULAR_SERVICE_IDS.includes(defSvc.id);
      const savedSource =
        isModular && saved.source && validSources.includes(saved.source)
          ? saved.source
          : defSvc.source;
      const nextConfigPath =
        isModular && savedSource
          ? resolveServiceConfigPath(defSvc.id, keepVersion, savedSource)
          : saved.configPath?.includes('/StackForge.app/')
            ? saved.configPath.replace('/StackForge.app/', `/${APP_NAME}.app/`)
            : saved.configPath?.includes('/Application Support/StackForge/')
              ? saved.configPath.replace(
                  '/Application Support/StackForge/',
                  `/Application Support/${APP_NAME}/`
                )
              : defSvc.configPath;
      const nextDataPath = saved.dataPath?.includes('/Application Support/StackForge/')
        ? saved.dataPath.replace(
            '/Application Support/StackForge/',
            `/Application Support/${APP_NAME}/`
          )
        : (saved.dataPath ?? defSvc.dataPath);
      return {
        ...defSvc,
        ...saved,
        subtitle: defSvc.subtitle,
        version: keepVersion,
        source: savedSource,
        availableVersions: defSvc.availableVersions,
        configPath: nextConfigPath ?? defSvc.configPath,
        dataPath: nextDataPath,
      };
    });
    const migratedNodeApps = Array.isArray(parsed.nodeApps)
      ? parsed.nodeApps.map((app) => {
          const defaultMatch = DEFAULT_STACK_STATE.nodeApps.find((d) => d.id === app.id);
          return {
            ...app,
            nodeVersion: migrateNodeVersion(app.nodeVersion),
            packageManager: app.packageManager ?? defaultMatch?.packageManager ?? 'npm',
            yarnVersion: app.yarnVersion ?? defaultMatch?.yarnVersion ?? YARN_VERSION_OPTIONS[0],
            packages: Array.isArray(app.packages)
              ? app.packages
              : (defaultMatch?.packages ?? []),
          };
        })
      : DEFAULT_STACK_STATE.nodeApps;
    const savedRootCa = parsed.rootCa;
    const migratedRootCa = {
      ...DEFAULT_STACK_STATE.rootCa,
      ...(savedRootCa ?? {}),
      commonName:
        !savedRootCa?.commonName || savedRootCa.commonName === 'StackForge Local Development CA'
          ? DEFAULT_STACK_STATE.rootCa.commonName
          : savedRootCa.commonName,
      organization:
        !savedRootCa?.organization || savedRootCa.organization === 'StackForge Local'
          ? DEFAULT_STACK_STATE.rootCa.organization
          : savedRootCa.organization,
      certPath: savedRootCa?.certPath?.includes('/Application Support/StackForge/')
        ? savedRootCa.certPath.replace(
            '/Application Support/StackForge/',
            `/Application Support/${APP_NAME}/`
          )
        : (savedRootCa?.certPath ?? DEFAULT_STACK_STATE.rootCa.certPath),
    };
    const savedDmg = parsed.dmgConfig;
    const migratedDmg = {
      ...DEFAULT_STACK_STATE.dmgConfig,
      ...(savedDmg ?? {}),
      appName:
        !savedDmg?.appName || savedDmg.appName === 'StackForge'
          ? APP_NAME
          : savedDmg.appName,
      bundleId:
        !savedDmg?.bundleId || savedDmg.bundleId === 'com.stackforge.macos'
          ? DEFAULT_STACK_STATE.dmgConfig.bundleId
          : savedDmg.bundleId,
      volumeName:
        !savedDmg?.volumeName || savedDmg.volumeName === 'StackForge Universal'
          ? DEFAULT_STACK_STATE.dmgConfig.volumeName
          : savedDmg.volumeName,
      bundleModularPkgs:
        typeof savedDmg?.bundleModularPkgs === 'boolean'
          ? savedDmg.bundleModularPkgs
          : DEFAULT_STACK_STATE.dmgConfig.bundleModularPkgs,
      githubRepo:
        typeof savedDmg?.githubRepo === 'string' && savedDmg.githubRepo.trim()
          ? savedDmg.githubRepo
          : DEFAULT_STACK_STATE.dmgConfig.githubRepo,
      version: APP_VERSION,
    };
    return {
      ...DEFAULT_STACK_STATE,
      ...parsed,
      services: migratedServices,
      nodeApps: migratedNodeApps,
      mysqlTables: Array.isArray(parsed.mysqlTables)
        ? parsed.mysqlTables
        : DEFAULT_STACK_STATE.mysqlTables,
      installedScripts: Array.isArray(parsed.installedScripts)
        ? parsed.installedScripts
        : DEFAULT_STACK_STATE.installedScripts,
      rootCa: migratedRootCa,
      dmgConfig: migratedDmg,
    };
  } catch {
    return DEFAULT_STACK_STATE;
  }
}

function nowStamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const THEME_KEY = 'sparkstackforge-theme';
const LEGACY_THEME_KEY = 'stackforge-theme';

export default function App() {
  const [state, setState] = useState<StackState>(loadInitialState);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const nextPidRef = useRef(4600);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved =
        window.localStorage.getItem(THEME_KEY) ??
        window.localStorage.getItem(LEGACY_THEME_KEY);
      return saved === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues.
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage issues.
    }
  }, [darkMode]);

  const conflicts = useMemo(
    () => detectPortConflicts(state.services, state.nodeApps),
    [state.services, state.nodeApps]
  );

  const telemetryAlerts = useMemo(
    () => computeStackTelemetry(state, conflicts).alerts.length,
    [state, conflicts]
  );

  const sslDir =
    state.services.find((s) => s.id === 'ssl')?.dataPath ??
    `/Users/dev/Library/Application Support/${APP_NAME}/ssl/certs`;

  function allocatePid(): number {
    nextPidRef.current += 1;
    return nextPidRef.current;
  }

  function handleToggleService(id: ServiceId) {
    const pid = allocatePid();
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) => {
        if (s.id !== id) {
          return s;
        }
        const nextRunning = s.status !== 'running';
        const stamp = nowStamp();
        const defaultMem: Record<ServiceId, number> = {
          nginx: 28,
          apache: 64,
          php: 94,
          node: 142,
          python: 48,
          mysql: 286,
          dns: 12,
          ssl: 0,
        };
        return {
          ...s,
          status: nextRunning ? 'running' : 'stopped',
          pid: nextRunning && s.id !== 'ssl' ? pid : null,
          memoryMb: nextRunning ? defaultMem[s.id] : 0,
          logLines: [
            ...s.logLines.slice(-11),
            `${stamp} [${s.id}] ${nextRunning ? `Started ${s.name} on port ${s.port}` : `Stopped ${s.name} cleanly`}`,
          ],
        };
      }),
    }));
  }

  function handleRestartService(id: ServiceId) {
    const pid = allocatePid();
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === id
          ? {
              ...s,
              status: 'running',
              pid: s.id === 'ssl' ? null : pid,
              logLines: [
                ...s.logLines.slice(-11),
                `${nowStamp()} [${s.id}] Reloaded configuration and restarted ${s.name}`,
              ],
            }
          : s
      ),
    }));
  }

  function handleChangeServiceVersion(id: ServiceId, version: string) {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === id
          ? {
              ...s,
              version,
              configPath: MODULAR_SERVICE_IDS.includes(id)
                ? resolveServiceConfigPath(id, version, s.source ?? 'native')
                : s.configPath,
              logLines: [
                ...s.logLines.slice(-11),
                `${nowStamp()} [${s.id}] Switched active binary version to ${version}`,
              ],
            }
          : s
      ),
    }));
  }

  function handleChangeServiceSource(id: ServiceId, source: RuntimeSource) {
    const sourceLabels: Record<RuntimeSource, string> = {
      native: 'Native (Bundled)',
      brew: 'Homebrew',
      'github-pkg': 'GitHub PKG',
    };
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === id
          ? {
              ...s,
              source,
              configPath: resolveServiceConfigPath(id, s.version, source),
              logLines: [
                ...s.logLines.slice(-11),
                `${nowStamp()} [${s.id}] Switched runtime source to ${sourceLabels[source]}`,
              ],
            }
          : s
      ),
    }));
  }

  function handleChangeServicePort(id: ServiceId, port: number) {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === id
          ? {
              ...s,
              port,
              logLines: [
                ...s.logLines.slice(-11),
                `${nowStamp()} [${s.id}] Updated listen port to ${port}`,
              ],
            }
          : s
      ),
    }));
  }

  function handleToggleAutoStart(id: ServiceId) {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === id ? { ...s, autoStart: !s.autoStart } : s
      ),
    }));
  }

  function handleStartAll() {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) => ({
        ...s,
        status: 'running',
        pid: s.id === 'ssl' ? null : s.pid ?? allocatePid(),
        memoryMb:
          s.memoryMb > 0
            ? s.memoryMb
            : s.id === 'apache'
              ? 64
              : s.id === 'mysql'
                ? 286
                : s.id === 'node'
                  ? 142
                  : s.id === 'php'
                    ? 94
                    : s.id === 'python'
                      ? 48
                      : s.id === 'nginx'
                        ? 28
                        : s.id === 'dns'
                          ? 12
                          : 0,
      })),
    }));
  }

  function handleStopAll() {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) => ({
        ...s,
        status: 'stopped',
        pid: null,
        memoryMb: 0,
      })),
    }));
  }

  function handleSaveVhost(vhost: VirtualHost, createDnsRecord: boolean) {
    setState((prev) => {
      const exists = prev.vhosts.some((v) => v.id === vhost.id);
      const nextVhosts = exists
        ? prev.vhosts.map((v) => (v.id === vhost.id ? vhost : v))
        : [vhost, ...prev.vhosts];

      const shouldAddDns =
        createDnsRecord &&
        !prev.dnsRecords.some(
          (r) => r.type === 'A' && r.host.toLowerCase() === vhost.domain.toLowerCase()
        );

      const nextDns = shouldAddDns
        ? [
            {
              id: `dns-${Date.now()}`,
              host: vhost.domain,
              type: 'A' as const,
              value: '127.0.0.1',
              ttl: 60,
              enabled: true,
              comment: `Auto-created for virtual host ${vhost.domain}`,
            },
            ...prev.dnsRecords,
          ]
        : prev.dnsRecords;

      return { ...prev, vhosts: nextVhosts, dnsRecords: nextDns };
    });
  }

  function handleToggleVhost(id: string) {
    setState((prev) => ({
      ...prev,
      vhosts: prev.vhosts.map((v) =>
        v.id === id ? { ...v, enabled: !v.enabled } : v
      ),
    }));
  }

  function handleDeleteVhost(id: string) {
    setState((prev) => ({
      ...prev,
      vhosts: prev.vhosts.filter((v) => v.id !== id),
    }));
  }

  function handleAddDnsRecord(record: DnsRecord) {
    setState((prev) => ({
      ...prev,
      dnsRecords: [record, ...prev.dnsRecords],
    }));
  }

  function handleToggleDnsRecord(id: string) {
    setState((prev) => ({
      ...prev,
      dnsRecords: prev.dnsRecords.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  }

  function handleDeleteDnsRecord(id: string) {
    setState((prev) => ({
      ...prev,
      dnsRecords: prev.dnsRecords.filter((r) => r.id !== id),
    }));
  }

  function handleIssueCert(cert: SslCertificate) {
    setState((prev) => ({
      ...prev,
      certificates: [cert, ...prev.certificates],
    }));
  }

  function handleRenewCert(id: string) {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + MACOS_MAX_LEAF_CERT_DAYS);
    const expiryStr = expiry.toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      certificates: prev.certificates.map((c) =>
        c.id === id
          ? {
              ...c,
              status: 'valid',
              issuedAt: new Date().toISOString().slice(0, 10),
              expiresAt: expiryStr,
            }
          : c
      ),
    }));
  }

  function handleRevokeCert(id: string) {
    setState((prev) => ({
      ...prev,
      certificates: prev.certificates.map((c) =>
        c.id === id ? { ...c, status: 'revoked', trustedInKeychain: false } : c
      ),
    }));
  }

  function handleDeleteCert(id: string) {
    setState((prev) => ({
      ...prev,
      certificates: prev.certificates.filter((c) => c.id !== id),
    }));
  }

  function handleAddNodeApp(app: NodeApp) {
    setState((prev) => ({
      ...prev,
      nodeApps: [app, ...prev.nodeApps],
    }));
  }

  function handleToggleNodeApp(id: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((a) =>
        a.id === id
          ? { ...a, status: a.status === 'running' ? 'stopped' : 'running' }
          : a
      ),
    }));
  }

  function handleRestartNodeApp(id: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((a) =>
        a.id === id ? { ...a, status: 'running' } : a
      ),
    }));
  }

  function handleDeleteNodeApp(id: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.filter((a) => a.id !== id),
    }));
  }

  function handleChangePackageManager(
    appId: string,
    pm: PackageManager,
    yarnVersion?: string
  ) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((app) =>
        app.id === appId
          ? {
              ...app,
              packageManager: pm,
              yarnVersion: yarnVersion ?? app.yarnVersion ?? YARN_VERSION_OPTIONS[0],
            }
          : app
      ),
    }));
  }

  function handleAddPackage(appId: string, pkg: NodePackageItem) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((app) =>
        app.id === appId
          ? {
              ...app,
              packages: [
                ...app.packages.filter((p) => p.name.toLowerCase() !== pkg.name.toLowerCase()),
                pkg,
              ],
            }
          : app
      ),
    }));
  }

  function handleUpdatePackage(appId: string, pkgName: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((app) =>
        app.id === appId
          ? {
              ...app,
              packages: app.packages.map((p) =>
                p.name === pkgName ? { ...p, current: p.latest } : p
              ),
            }
          : app
      ),
    }));
  }

  function handleUpdateAllPackages(appId: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((app) =>
        app.id === appId
          ? {
              ...app,
              packages: app.packages.map((p) => ({ ...p, current: p.latest })),
            }
          : app
      ),
    }));
  }

  function handleRemovePackage(appId: string, pkgName: string) {
    setState((prev) => ({
      ...prev,
      nodeApps: prev.nodeApps.map((app) =>
        app.id === appId
          ? {
              ...app,
              packages: app.packages.filter((p) => p.name !== pkgName),
            }
          : app
      ),
    }));
  }

  function handleAddDatabase(db: MysqlDatabase) {
    setState((prev) => ({
      ...prev,
      databases: [...prev.databases, db],
    }));
  }

  function handleDeleteDatabase(id: string) {
    setState((prev) => {
      const target = prev.databases.find((d) => d.id === id);
      return {
        ...prev,
        databases: prev.databases.filter((d) => d.id !== id),
        mysqlTables: target
          ? prev.mysqlTables.filter((t) => t.dbName !== target.name)
          : prev.mysqlTables,
      };
    });
  }

  function handleAddUser(user: MysqlUser) {
    setState((prev) => ({
      ...prev,
      mysqlUsers: [...prev.mysqlUsers, user],
    }));
  }

  function handleResetUserPassword(
    id: string,
    authPlugin: MysqlUser['authPlugin']
  ) {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      mysqlUsers: prev.mysqlUsers.map((u) =>
        u.id === id
          ? { ...u, authPlugin, lastPasswordReset: today }
          : u
      ),
    }));
  }

  function handleDeleteUser(id: string) {
    setState((prev) => ({
      ...prev,
      mysqlUsers: prev.mysqlUsers.filter((u) => u.id !== id),
    }));
  }

  function handleCreateTable(table: MysqlTable) {
    setState((prev) => ({
      ...prev,
      mysqlTables: [...prev.mysqlTables, table],
      databases: prev.databases.map((d) =>
        d.name === table.dbName ? { ...d, tablesCount: d.tablesCount + 1 } : d
      ),
    }));
  }

  function handleDeleteTable(tableId: string) {
    setState((prev) => {
      const target = prev.mysqlTables.find((t) => t.id === tableId);
      return {
        ...prev,
        mysqlTables: prev.mysqlTables.filter((t) => t.id !== tableId),
        databases: target
          ? prev.databases.map((d) =>
              d.name === target.dbName
                ? { ...d, tablesCount: Math.max(0, d.tablesCount - 1) }
                : d
            )
          : prev.databases,
      };
    });
  }

  function handleAddColumn(tableId: string, column: MysqlColumn) {
    setState((prev) => ({
      ...prev,
      mysqlTables: prev.mysqlTables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              columns: [...t.columns, column],
              rows: t.rows.map((r) => ({
                ...r,
                [column.name]:
                  column.defaultValue !== undefined
                    ? column.defaultValue
                    : column.nullable
                      ? null
                      : '',
              })),
            }
          : t
      ),
    }));
  }

  function handleInsertRow(
    tableId: string,
    row: Record<string, string | number | null>
  ) {
    setState((prev) => ({
      ...prev,
      mysqlTables: prev.mysqlTables.map((t) =>
        t.id === tableId ? { ...t, rows: [...t.rows, row] } : t
      ),
    }));
  }

  function handleUpdateRow(
    tableId: string,
    rowIndex: number,
    row: Record<string, string | number | null>
  ) {
    setState((prev) => ({
      ...prev,
      mysqlTables: prev.mysqlTables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              rows: t.rows.map((existing, idx) => (idx === rowIndex ? row : existing)),
            }
          : t
      ),
    }));
  }

  function handleDeleteRow(tableId: string, rowIndex: number) {
    setState((prev) => ({
      ...prev,
      mysqlTables: prev.mysqlTables.map((t) =>
        t.id === tableId
          ? { ...t, rows: t.rows.filter((_, idx) => idx !== rowIndex) }
          : t
      ),
    }));
  }

  function handleInstallScript(payload: {
    script: InstalledScript;
    createDb: boolean;
    sslEnabled: boolean;
    proxyPort?: number;
  }) {
    const { script, createDb, sslEnabled, proxyPort } = payload;
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const nextScripts = [script, ...prev.installedScripts];
      const hasVhost = prev.vhosts.some(
        (v) => v.domain.toLowerCase() === script.domain.toLowerCase()
      );
      const nextVhosts: VirtualHost[] = hasVhost
        ? prev.vhosts
        : [
            {
              id: `vh-${Date.now()}`,
              domain: script.domain,
              aliases: [`www.${script.domain}`],
              engine: script.engine,
              documentRoot: script.directory,
              phpVersion: script.runtime === 'php' ? script.runtimeVersion : '8.6',
              proxyTargetPort: script.engine === 'proxy' ? (proxyPort ?? 8000) : undefined,
              sslEnabled,
              forceHttps: sslEnabled,
              http2: true,
              enabled: true,
              createdAt: today,
            },
            ...prev.vhosts,
          ];
      const hasDns = prev.dnsRecords.some(
        (r) => r.type === 'A' && r.host.toLowerCase() === script.domain.toLowerCase()
      );
      const nextDns: DnsRecord[] = hasDns
        ? prev.dnsRecords
        : [
            {
              id: `dns-${Date.now()}`,
              host: script.domain,
              type: 'A',
              value: '127.0.0.1',
              ttl: 60,
              enabled: true,
              comment: `Auto-created for ${script.name}`,
            },
            ...prev.dnsRecords,
          ];
      const shouldCreateDb =
        createDb &&
        Boolean(script.dbName) &&
        !prev.databases.some(
          (d) => d.name.toLowerCase() === (script.dbName ?? '').toLowerCase()
        );
      const nextDatabases: MysqlDatabase[] = shouldCreateDb && script.dbName
        ? [
            ...prev.databases,
            {
              id: `db-${Date.now()}`,
              name: script.dbName,
              charset: 'utf8mb4',
              collation: 'utf8mb4_unicode_ci',
              sizeMb: 0.2,
              tablesCount: 0,
              createdAt: today,
            },
          ]
        : prev.databases;
      return {
        ...prev,
        installedScripts: nextScripts,
        vhosts: nextVhosts,
        dnsRecords: nextDns,
        databases: nextDatabases,
      };
    });
  }

  function handleUninstallScript(id: string) {
    setState((prev) => ({
      ...prev,
      installedScripts: prev.installedScripts.filter((s) => s.id !== id),
    }));
  }

  function handleResetDefaults() {
    setState(DEFAULT_STACK_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  const runningServices = state.services.filter((s) => s.status === 'running').length;

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] dark:bg-[#0F1115] text-slate-900 dark:text-slate-100">
      <Sidebar
        active={activeSection}
        onSelect={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          runningServices,
          totalServices: state.services.length,
          telemetryAlerts,
          vhosts: state.vhosts.length,
          apps: state.installedScripts.length,
          dns: state.dnsRecords.length,
          certs: state.certificates.filter((c) => c.status !== 'revoked').length,
          nodeApps: state.nodeApps.length,
          databases: state.databases.length,
        }}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#14171D]/90 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">
                {APP_NAME}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              aria-label="Reset stack configuration to defaults"
              title="Reset defaults"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {activeSection !== 'dmg' && (
              <button
                type="button"
                onClick={() => setActiveSection('dmg')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <HardDriveDownload className="h-3.5 w-3.5" />
                Export DMG
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeSection === 'overview' && (
            <OverviewView
              state={state}
              conflicts={conflicts}
              onToggleService={handleToggleService}
              onRestartService={handleRestartService}
              onChangeServiceVersion={handleChangeServiceVersion}
              onChangeServiceSource={handleChangeServiceSource}
              onChangeServicePort={handleChangeServicePort}
              onToggleAutoStart={handleToggleAutoStart}
              onUpdatePhpSettings={(patch) =>
                setState((prev) => ({
                  ...prev,
                  phpSettings: { ...prev.phpSettings, ...patch },
                }))
              }
              onStartAll={handleStartAll}
              onStopAll={handleStopAll}
              onNavigate={setActiveSection}
            />
          )}

          <Suspense
            fallback={
              <div
                aria-busy="true"
                aria-label="Loading view"
                className="space-y-4"
              >
                <div className="h-8 w-56 rounded-lg bg-slate-200/70 dark:bg-slate-800/70" />
                <div className="h-24 w-full rounded-xl bg-white dark:bg-[#171A21] border border-slate-200 dark:border-slate-800" />
                <div className="h-64 w-full rounded-xl bg-white dark:bg-[#171A21] border border-slate-200 dark:border-slate-800" />
              </div>
            }
          >
            {activeSection === 'telemetry' && (
              <TelemetryView
                state={state}
                conflicts={conflicts}
                darkMode={darkMode}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'vhosts' && (
              <VhostsView
                vhosts={state.vhosts}
                sslDir={sslDir}
                defaultTld={state.dnsSettings.tld}
                onSaveVhost={handleSaveVhost}
                onToggleVhost={handleToggleVhost}
                onDeleteVhost={handleDeleteVhost}
              />
            )}

            {activeSection === 'apps' && (
              <AppsCatalogView
                installed={state.installedScripts}
                defaultTld={state.dnsSettings.tld}
                defaultRootPath={state.dmgConfig.rootPath}
                onInstallScript={handleInstallScript}
                onUninstallScript={handleUninstallScript}
              />
            )}

            {activeSection === 'dns' && (
              <DnsView
                state={state}
                onAddRecord={handleAddDnsRecord}
                onToggleRecord={handleToggleDnsRecord}
                onDeleteRecord={handleDeleteDnsRecord}
                onUpdateSettings={(patch) =>
                  setState((prev) => ({
                    ...prev,
                    dnsSettings: { ...prev.dnsSettings, ...patch },
                  }))
                }
              />
            )}

            {activeSection === 'ssl' && (
              <SslView
                state={state}
                onIssueCert={handleIssueCert}
                onRenewCert={handleRenewCert}
                onRevokeCert={handleRevokeCert}
                onDeleteCert={handleDeleteCert}
                onToggleRootTrust={() =>
                  setState((prev) => ({
                    ...prev,
                    rootCa: {
                      ...prev.rootCa,
                      trustedInSystemKeychain: !prev.rootCa.trustedInSystemKeychain,
                    },
                  }))
                }
              />
            )}

            {activeSection === 'node' && (
              <NodeAppsView
                apps={state.nodeApps}
                defaultTld={state.dnsSettings.tld}
                onAddApp={handleAddNodeApp}
                onToggleApp={handleToggleNodeApp}
                onRestartApp={handleRestartNodeApp}
                onDeleteApp={handleDeleteNodeApp}
                onChangePackageManager={handleChangePackageManager}
                onAddPackage={handleAddPackage}
                onUpdatePackage={handleUpdatePackage}
                onUpdateAllPackages={handleUpdateAllPackages}
                onRemovePackage={handleRemovePackage}
              />
            )}

            {activeSection === 'mysql' && (
              <MysqlView
                state={state}
                onAddDatabase={handleAddDatabase}
                onDeleteDatabase={handleDeleteDatabase}
                onAddUser={handleAddUser}
                onResetUserPassword={handleResetUserPassword}
                onDeleteUser={handleDeleteUser}
                onUpdateSettings={(patch) =>
                  setState((prev) => ({
                    ...prev,
                    mysqlSettings: { ...prev.mysqlSettings, ...patch },
                  }))
                }
                onCreateTable={handleCreateTable}
                onDeleteTable={handleDeleteTable}
                onAddColumn={handleAddColumn}
                onInsertRow={handleInsertRow}
                onUpdateRow={handleUpdateRow}
                onDeleteRow={handleDeleteRow}
              />
            )}

            {activeSection === 'configs' && <ConfigsView state={state} />}

            {activeSection === 'dmg' && (
              <DmgBuilderView
                state={state}
                onUpdateConfig={(patch: Partial<DmgBuildConfig>) =>
                  setState((prev) => ({
                    ...prev,
                    dmgConfig: { ...prev.dmgConfig, ...patch },
                  }))
                }
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
