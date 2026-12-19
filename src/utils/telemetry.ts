import {
  APP_NAME,
  APP_VERSION,
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
} from '../data/defaults';
import {
  MODULAR_SERVICE_IDS,
  type DnsRecordType,
  type NavSection,
  type PortConflict,
  type RuntimeSource,
  type ServiceId,
  type StackState,
} from '../types/stack';

export type TelemetrySeverity = 'critical' | 'warning' | 'info';

export interface TelemetryAlert {
  id: string;
  severity: TelemetrySeverity;
  category: string;
  title: string;
  detail: string;
  targetSection: NavSection;
}

export interface PortAllocationEntry {
  port: number;
  ownerId: string;
  ownerName: string;
  kind: 'service' | 'ssl' | 'node';
  status: 'running' | 'stopped' | 'error';
  conflict: boolean;
}

export interface UnifiedLogEntry {
  id: string;
  serviceId: ServiceId;
  serviceName: string;
  timestamp: string;
  message: string;
  raw: string;
}

export interface OutdatedPackageEntry {
  appId: string;
  appName: string;
  packageManager: 'npm' | 'yarn';
  name: string;
  current: string;
  latest: string;
  kind: 'dependencies' | 'devDependencies';
}

export interface CertExpiryEntry {
  id: string;
  commonName: string;
  status: 'valid' | 'expiring' | 'revoked';
  daysRemaining: number;
  expiresAt: string;
  algorithm: string;
  trustedInKeychain: boolean;
}

export interface TelemetrySample {
  timestamp: string;
  label: string;
  stackMemoryMb: number;
  runningServices: number;
  jsHeapUsedMb: number | null;
}

export interface BrowserTelemetry {
  capturedAt: string;
  userAgent: string;
  language: string;
  platform: string;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  viewport: string;
  devicePixelRatio: number;
  online: boolean;
  darkMode: boolean;
  storageBytes: number;
  storageQuotaEstimateMb: number | null;
  ttfbMs: number | null;
  domInteractiveMs: number | null;
  domContentLoadedMs: number | null;
  loadEventMs: number | null;
  fcpMs: number | null;
  resourceCount: number;
  transferSizeKb: number;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
}

export interface StackTelemetrySummary {
  capturedAt: string;
  services: {
    total: number;
    running: number;
    stopped: number;
    error: number;
    autoStartEnabled: number;
    totalMemoryMb: number;
    totalCpuPercent: number;
    sourceBreakdown: Record<RuntimeSource, number>;
    eolRuntimes: Array<{ id: ServiceId; name: string; version: string }>;
    memoryRanking: Array<{
      id: ServiceId;
      name: string;
      status: 'running' | 'stopped' | 'error';
      source: RuntimeSource | 'builtin';
      version: string;
      memoryMb: number;
      sharePercent: number;
      cpuPercent: number;
      pid: number | null;
    }>;
  };
  vhosts: {
    total: number;
    active: number;
    sslEnabled: number;
    forceHttps: number;
    http2Enabled: number;
    httpsCoveragePercent: number;
    byEngine: Record<'nginx' | 'apache' | 'proxy', number>;
  };
  ssl: {
    rootCaTrusted: boolean;
    rootCaCommonName: string;
    total: number;
    valid: number;
    expiring: number;
    revoked: number;
    trustedCount: number;
    soonestExpiry: CertExpiryEntry | null;
    certificates: CertExpiryEntry[];
  };
  dns: {
    tld: string;
    listenAddress: string;
    wildcardEnabled: boolean;
    cacheSize: number;
    upstreamServers: string[];
    totalRecords: number;
    enabledRecords: number;
    byType: Record<DnsRecordType, number>;
  };
  ports: {
    allocations: PortAllocationEntry[];
    activeListeningCount: number;
    conflictCount: number;
  };
  node: {
    totalApps: number;
    runningApps: number;
    npmApps: number;
    yarnApps: number;
    totalPackages: number;
    outdatedPackages: OutdatedPackageEntry[];
  };
  mysql: {
    version: string;
    bindAddress: string;
    maxConnections: number;
    innodbBufferPoolMb: number;
    slowQueryLog: boolean;
    databaseCount: number;
    totalSizeMb: number;
    totalTablesCount: number;
    explorerTablesCount: number;
    explorerRowsCount: number;
    userCount: number;
    cachingSha2Users: number;
    nativePasswordUsers: number;
  };
  apps: {
    installedCount: number;
    byRuntime: Record<'php' | 'node' | 'python', number>;
  };
  ci: {
    appName: string;
    version: string;
    minMacOS: string;
    architectures: string;
    compression: string;
    bundleModularPkgs: boolean;
    notarize: boolean;
    installLaunchAgents: boolean;
    homebrewFallback: boolean;
    githubRepo: string;
    workflowCount: number;
  };
  alerts: TelemetryAlert[];
  logs: UnifiedLogEntry[];
}

const SENSITIVE_KEY_PATTERN = /(secret|token|password|passwd|api[-_]?key|private[-_]?key|credential)/i;
const SPACE_LOG_PREFIX_PATTERN = /^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+(.*)$/;
const ISO_LOG_PREFIX_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z?\s+(.*)$/;
const PHP_LOG_PREFIX_PATTERN = /^\[(\d{2}-[A-Za-z]{3}-\d{4}\s+\d{2}:\d{2}:\d{2})\]\s+(.*)$/;
const MS_PER_DAY = 86_400_000;

const MONTH_MAP: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};

function parseLogLine(raw: string): { timestamp: string; message: string } {
  const spaceMatch = SPACE_LOG_PREFIX_PATTERN.exec(raw);
  if (spaceMatch) {
    return { timestamp: spaceMatch[1], message: spaceMatch[2] };
  }
  const isoMatch = ISO_LOG_PREFIX_PATTERN.exec(raw);
  if (isoMatch) {
    return { timestamp: `${isoMatch[1]} ${isoMatch[2]}`, message: isoMatch[3] };
  }
  const phpMatch = PHP_LOG_PREFIX_PATTERN.exec(raw);
  if (phpMatch) {
    const [day, mon, yearAndTime] = phpMatch[1].split('-');
    const [year, time] = yearAndTime.split(/\s+/);
    const monthNum = MONTH_MAP[mon];
    if (day && monthNum && year && time) {
      return { timestamp: `${year}-${monthNum}-${day} ${time}`, message: phpMatch[2] };
    }
  }
  return { timestamp: '—', message: raw };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function daysBetween(expiryIsoDate: string, nowMs: number): number {
  const parsed = Date.parse(`${expiryIsoDate}T23:59:59Z`);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.ceil((parsed - nowMs) / MS_PER_DAY);
}

export function computeStackTelemetry(
  state: StackState,
  conflicts: PortConflict[],
  nowMs: number = Date.now(),
  storageBytes: number = 0
): StackTelemetrySummary {
  const runningServices = state.services.filter((s) => s.status === 'running');
  const stoppedServices = state.services.filter((s) => s.status === 'stopped');
  const errorServices = state.services.filter((s) => s.status === 'error');
  const totalMemoryMb = round1(
    state.services.reduce((acc, s) => acc + (s.status === 'running' ? s.memoryMb : 0), 0)
  );
  const totalCpuPercent = round1(
    state.services.reduce((acc, s) => acc + (s.status === 'running' ? s.cpuPercent : 0), 0)
  );

  const sourceBreakdown: Record<RuntimeSource, number> = {
    native: 0,
    brew: 0,
    'github-pkg': 0,
  };
  const eolRuntimes: Array<{ id: ServiceId; name: string; version: string }> = [];

  for (const svc of state.services) {
    if (MODULAR_SERVICE_IDS.includes(svc.id)) {
      const src: RuntimeSource = svc.source ?? 'native';
      sourceBreakdown[src] += 1;
    }
    if (svc.version.toUpperCase().includes('EOL')) {
      eolRuntimes.push({ id: svc.id, name: svc.name, version: svc.version });
    }
  }

  const memoryRanking = [...state.services]
    .sort((a, b) => {
      const memA = a.status === 'running' ? a.memoryMb : 0;
      const memB = b.status === 'running' ? b.memoryMb : 0;
      return memB - memA || a.name.localeCompare(b.name);
    })
    .map((svc) => {
      const activeMem = svc.status === 'running' ? svc.memoryMb : 0;
      return {
        id: svc.id,
        name: svc.name,
        status: svc.status,
        source: (MODULAR_SERVICE_IDS.includes(svc.id)
          ? (svc.source ?? 'native')
          : 'builtin') as RuntimeSource | 'builtin',
        version: svc.version,
        memoryMb: activeMem,
        sharePercent: totalMemoryMb > 0 ? round1((activeMem / totalMemoryMb) * 100) : 0,
        cpuPercent: svc.status === 'running' ? svc.cpuPercent : 0,
        pid: svc.pid,
      };
    });

  // Virtual hosts
  const byEngine: Record<'nginx' | 'apache' | 'proxy', number> = {
    nginx: 0,
    apache: 0,
    proxy: 0,
  };
  let activeVhosts = 0;
  let sslVhosts = 0;
  let forceHttpsVhosts = 0;
  let http2Vhosts = 0;
  for (const vh of state.vhosts) {
    byEngine[vh.engine] += 1;
    if (vh.enabled) activeVhosts += 1;
    if (vh.sslEnabled) sslVhosts += 1;
    if (vh.forceHttps) forceHttpsVhosts += 1;
    if (vh.http2) http2Vhosts += 1;
  }
  const httpsCoveragePercent =
    state.vhosts.length > 0 ? round1((sslVhosts / state.vhosts.length) * 100) : 0;

  // SSL Certificates
  const certificates: CertExpiryEntry[] = state.certificates
    .map((cert) => ({
      id: cert.id,
      commonName: cert.commonName,
      status: cert.status,
      daysRemaining: daysBetween(cert.expiresAt, nowMs),
      expiresAt: cert.expiresAt,
      algorithm: cert.algorithm,
      trustedInKeychain: cert.trustedInKeychain,
    }))
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const activeCerts = certificates.filter((c) => c.status !== 'revoked');
  const soonestExpiry = activeCerts.length > 0 ? activeCerts[0] : null;

  // DNS
  const byType: Record<DnsRecordType, number> = {
    A: 0,
    AAAA: 0,
    CNAME: 0,
    MX: 0,
    TXT: 0,
  };
  let enabledDns = 0;
  for (const rec of state.dnsRecords) {
    byType[rec.type] += 1;
    if (rec.enabled) enabledDns += 1;
  }

  // Port Allocation Map
  const conflictPorts = new Set(conflicts.map((c) => c.port));
  const allocations: PortAllocationEntry[] = [];
  for (const svc of state.services) {
    if (svc.id === 'ssl' || svc.id === 'node') {
      continue;
    }
    allocations.push({
      port: svc.port,
      ownerId: svc.id,
      ownerName: svc.name,
      kind: 'service',
      status: svc.status,
      conflict: conflictPorts.has(svc.port),
    });
    if (svc.sslPort) {
      allocations.push({
        port: svc.sslPort,
        ownerId: `${svc.id}-ssl`,
        ownerName: `${svc.name} (HTTPS)`,
        kind: 'ssl',
        status: svc.status,
        conflict: conflictPorts.has(svc.sslPort),
      });
    }
  }
  for (const app of state.nodeApps) {
    allocations.push({
      port: app.port,
      ownerId: app.id,
      ownerName: app.name,
      kind: 'node',
      status: app.status,
      conflict: conflictPorts.has(app.port),
    });
  }
  allocations.sort((a, b) => a.port - b.port || a.ownerName.localeCompare(b.ownerName));

  // Node.js apps & outdated packages
  const outdatedPackages: OutdatedPackageEntry[] = [];
  let totalPackages = 0;
  let npmApps = 0;
  let yarnApps = 0;
  for (const app of state.nodeApps) {
    if (app.packageManager === 'yarn') yarnApps += 1;
    else npmApps += 1;
    for (const pkg of app.packages) {
      totalPackages += 1;
      if (pkg.current !== pkg.latest) {
        outdatedPackages.push({
          appId: app.id,
          appName: app.name,
          packageManager: app.packageManager,
          name: pkg.name,
          current: pkg.current,
          latest: pkg.latest,
          kind: pkg.kind,
        });
      }
    }
  }

  // MySQL
  const mysqlSvc = state.services.find((s) => s.id === 'mysql');
  const totalSizeMb = round1(state.databases.reduce((acc, db) => acc + db.sizeMb, 0));
  const totalTablesCount = state.databases.reduce((acc, db) => acc + db.tablesCount, 0);
  const explorerRowsCount = state.mysqlTables.reduce((acc, t) => acc + t.rows.length, 0);
  const cachingSha2Users = state.mysqlUsers.filter(
    (u) => u.authPlugin === 'caching_sha2_password'
  ).length;
  const nativePasswordUsers = state.mysqlUsers.filter(
    (u) => u.authPlugin === 'mysql_native_password'
  ).length;

  // Installed apps
  const byRuntime: Record<'php' | 'node' | 'python', number> = {
    php: 0,
    node: 0,
    python: 0,
  };
  for (const script of state.installedScripts) {
    byRuntime[script.runtime] += 1;
  }

  // Unified chronological logs
  const logs: UnifiedLogEntry[] = [];
  for (const svc of state.services) {
    svc.logLines.forEach((raw, idx) => {
      const parsed = parseLogLine(raw);
      logs.push({
        id: `${svc.id}-${idx}`,
        serviceId: svc.id,
        serviceName: svc.name,
        timestamp: parsed.timestamp,
        message: parsed.message,
        raw,
      });
    });
  }
  logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id.localeCompare(a.id));

  // Actionable advisory findings derived purely from live stack state
  const alerts: TelemetryAlert[] = [];

  for (const conflict of conflicts) {
    alerts.push({
      id: `port-${conflict.port}`,
      severity: 'critical',
      category: 'Network',
      title: `Port ${conflict.port} conflict`,
      detail: `${conflict.services.map((s) => s.name).join(' and ')} are both bound to port ${conflict.port}.`,
      targetSection: 'overview',
    });
  }

  if (!state.rootCa.trustedInSystemKeychain) {
    alerts.push({
      id: 'ssl-root-untrusted',
      severity: 'warning',
      category: 'SSL / TLS',
      title: 'Local Root CA is not trusted in Keychain',
      detail: 'Safari and Chromium on macOS 12+ will show certificate warnings until trusted.',
      targetSection: 'ssl',
    });
  }

  for (const cert of certificates) {
    if (cert.status === 'expiring' || (cert.status === 'valid' && cert.daysRemaining <= 30)) {
      alerts.push({
        id: `cert-exp-${cert.id}`,
        severity: 'warning',
        category: 'SSL / TLS',
        title: `Certificate expiring soon: ${cert.commonName}`,
        detail: `${Math.max(0, cert.daysRemaining)} days remaining (expires ${cert.expiresAt}).`,
        targetSection: 'ssl',
      });
    } else if (cert.status === 'revoked') {
      alerts.push({
        id: `cert-rev-${cert.id}`,
        severity: 'info',
        category: 'SSL / TLS',
        title: `Revoked certificate retained: ${cert.commonName}`,
        detail: 'Remove obsolete certificates from local inventory if no longer needed.',
        targetSection: 'ssl',
      });
    }
  }

  for (const eol of eolRuntimes) {
    alerts.push({
      id: `eol-${eol.id}`,
      severity: 'warning',
      category: 'Runtime',
      title: `${eol.name} is using an EOL branch (${eol.version})`,
      detail: 'End-of-life branches no longer receive upstream security patches. Use only for legacy compatibility.',
      targetSection: 'overview',
    });
  }

  if (outdatedPackages.length > 0) {
    alerts.push({
      id: 'node-outdated-pkgs',
      severity: 'info',
      category: 'Packages',
      title: `${outdatedPackages.length} outdated Node.js package${outdatedPackages.length > 1 ? 's' : ''}`,
      detail: outdatedPackages
        .slice(0, 4)
        .map((p) => `${p.name} (${p.current} → ${p.latest})`)
        .join(', '),
      targetSection: 'node',
    });
  }

  if (nativePasswordUsers > 0) {
    alerts.push({
      id: 'mysql-legacy-auth',
      severity: 'warning',
      category: 'Database',
      title: `${nativePasswordUsers} MySQL account${nativePasswordUsers > 1 ? 's' : ''} using legacy mysql_native_password`,
      detail: 'MySQL 8.4/9.7 LTS prefers caching_sha2_password unless supporting MySQL 5.7 legacy clients.',
      targetSection: 'mysql',
    });
  }

  if (state.phpSettings.displayErrors) {
    alerts.push({
      id: 'php-display-errors',
      severity: 'info',
      category: 'PHP',
      title: 'PHP display_errors is enabled',
      detail: 'Acceptable for local debugging, but ensure it stays off before deploying to production.',
      targetSection: 'overview',
    });
  }

  if (state.phpSettings.xdebugEnabled) {
    alerts.push({
      id: 'php-xdebug-on',
      severity: 'info',
      category: 'Performance',
      title: 'Xdebug is active',
      detail: 'Keep Xdebug disabled when benchmarking PHP-FPM latency or memory usage.',
      targetSection: 'overview',
    });
  }

  if (!state.mysqlSettings.slowQueryLog) {
    alerts.push({
      id: 'mysql-slow-log-off',
      severity: 'info',
      category: 'Database',
      title: 'MySQL slow query log is disabled',
      detail: 'Enable slow_query_log in MySQL settings when profiling N+1 or unindexed queries.',
      targetSection: 'mysql',
    });
  }

  if (state.mysqlSettings.bindAddress !== '127.0.0.1' && state.mysqlSettings.bindAddress !== 'localhost') {
    alerts.push({
      id: 'mysql-open-bind',
      severity: 'warning',
      category: 'Security',
      title: `MySQL bound to ${state.mysqlSettings.bindAddress}`,
      detail: 'Local development databases should bind to 127.0.0.1 to avoid LAN exposure.',
      targetSection: 'mysql',
    });
  }

  if (storageBytes > 1_048_576) {
    alerts.push({
      id: 'storage-large',
      severity: 'warning',
      category: 'Browser',
      title: 'Local workspace storage exceeds 1 MB',
      detail: `SparkStackForge currently uses ${round1(storageBytes / 1024)} KB in localStorage.`,
      targetSection: 'telemetry',
    });
  }

  const severityOrder: Record<TelemetrySeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    capturedAt: new Date(nowMs).toISOString(),
    services: {
      total: state.services.length,
      running: runningServices.length,
      stopped: stoppedServices.length,
      error: errorServices.length,
      autoStartEnabled: state.services.filter((s) => s.autoStart).length,
      totalMemoryMb,
      totalCpuPercent,
      sourceBreakdown,
      eolRuntimes,
      memoryRanking,
    },
    vhosts: {
      total: state.vhosts.length,
      active: activeVhosts,
      sslEnabled: sslVhosts,
      forceHttps: forceHttpsVhosts,
      http2Enabled: http2Vhosts,
      httpsCoveragePercent,
      byEngine,
    },
    ssl: {
      rootCaTrusted: state.rootCa.trustedInSystemKeychain,
      rootCaCommonName: state.rootCa.commonName,
      total: certificates.length,
      valid: certificates.filter((c) => c.status === 'valid').length,
      expiring: certificates.filter((c) => c.status === 'expiring').length,
      revoked: certificates.filter((c) => c.status === 'revoked').length,
      trustedCount: certificates.filter((c) => c.trustedInKeychain).length,
      soonestExpiry,
      certificates,
    },
    dns: {
      tld: state.dnsSettings.tld,
      listenAddress: state.dnsSettings.listenAddress,
      wildcardEnabled: state.dnsSettings.wildcardEnabled,
      cacheSize: state.dnsSettings.cacheSize,
      upstreamServers: state.dnsSettings.upstreamServers,
      totalRecords: state.dnsRecords.length,
      enabledRecords: enabledDns,
      byType,
    },
    ports: {
      allocations,
      activeListeningCount: allocations.filter((p) => p.status === 'running').length,
      conflictCount: conflicts.length,
    },
    node: {
      totalApps: state.nodeApps.length,
      runningApps: state.nodeApps.filter((a) => a.status === 'running').length,
      npmApps,
      yarnApps,
      totalPackages,
      outdatedPackages,
    },
    mysql: {
      version: mysqlSvc?.version ?? '9.7.4 LTS',
      bindAddress: state.mysqlSettings.bindAddress,
      maxConnections: state.mysqlSettings.maxConnections,
      innodbBufferPoolMb: state.mysqlSettings.innodbBufferPoolMb,
      slowQueryLog: state.mysqlSettings.slowQueryLog,
      databaseCount: state.databases.length,
      totalSizeMb,
      totalTablesCount,
      explorerTablesCount: state.mysqlTables.length,
      explorerRowsCount,
      userCount: state.mysqlUsers.length,
      cachingSha2Users,
      nativePasswordUsers,
    },
    apps: {
      installedCount: state.installedScripts.length,
      byRuntime,
    },
    ci: {
      appName: state.dmgConfig.appName,
      version: state.dmgConfig.version,
      minMacOS: state.dmgConfig.minMacOS,
      architectures: state.dmgConfig.architectures,
      compression: state.dmgConfig.compression,
      bundleModularPkgs: state.dmgConfig.bundleModularPkgs,
      notarize: state.dmgConfig.notarize,
      installLaunchAgents: state.dmgConfig.installLaunchAgents,
      homebrewFallback: state.dmgConfig.includeHomebrewFallback,
      githubRepo: state.dmgConfig.githubRepo,
      workflowCount: 8,
    },
    alerts,
    logs,
  };
}

interface PerformanceMemoryLike {
  usedJSHeapSize?: number;
  jsHeapSizeLimit?: number;
}

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
}

export function measureStorageBytes(): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  try {
    const keys = [
      STORAGE_KEY,
      LEGACY_STORAGE_KEY,
      'sparkstackforge-theme',
      'stackforge-theme',
    ];
    let bytes = 0;
    for (const key of keys) {
      const value = window.localStorage.getItem(key);
      if (value) {
        bytes += (key.length + value.length) * 2;
      }
    }
    return bytes;
  } catch {
    return 0;
  }
}

export function captureBrowserTelemetry(darkMode: boolean): BrowserTelemetry {
  if (typeof window === 'undefined') {
    return {
      capturedAt: new Date().toISOString(),
      userAgent: 'non-browser',
      language: 'en',
      platform: 'node',
      hardwareConcurrency: null,
      deviceMemoryGb: null,
      viewport: '0x0',
      devicePixelRatio: 1,
      online: true,
      darkMode,
      storageBytes: 0,
      storageQuotaEstimateMb: null,
      ttfbMs: null,
      domInteractiveMs: null,
      domContentLoadedMs: null,
      loadEventMs: null,
      fcpMs: null,
      resourceCount: 0,
      transferSizeKb: 0,
      jsHeapUsedMb: null,
      jsHeapLimitMb: null,
    };
  }

  const navEntries = performance.getEntriesByType?.('navigation') as
    | PerformanceNavigationTiming[]
    | undefined;
  const nav = navEntries?.[0];
  const paintEntries = performance.getEntriesByType?.('paint') ?? [];
  const fcpEntry = paintEntries.find((entry) => entry.name === 'first-contentful-paint');
  const resources = (performance.getEntriesByType?.('resource') ??
    []) as PerformanceResourceTiming[];
  const totalTransferBytes = resources.reduce(
    (sum, r) => sum + (typeof r.transferSize === 'number' ? r.transferSize : 0),
    0
  );

  const perfMem = (performance as Performance & { memory?: PerformanceMemoryLike }).memory;
  const navExt = navigator as NavigatorWithExtras;

  return {
    capturedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform || 'Unknown',
    hardwareConcurrency:
      typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null,
    deviceMemoryGb:
      typeof navExt.deviceMemory === 'number' ? navExt.deviceMemory : null,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    devicePixelRatio: round1(window.devicePixelRatio || 1),
    online: navigator.onLine,
    darkMode,
    storageBytes: measureStorageBytes(),
    storageQuotaEstimateMb: null,
    ttfbMs: nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : null,
    domInteractiveMs: nav ? Math.max(0, Math.round(nav.domInteractive)) : null,
    domContentLoadedMs: nav
      ? Math.max(0, Math.round(nav.domContentLoadedEventEnd))
      : null,
    loadEventMs: nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null,
    fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : null,
    resourceCount: resources.length,
    transferSizeKb: round1(totalTransferBytes / 1024),
    jsHeapUsedMb:
      perfMem && typeof perfMem.usedJSHeapSize === 'number'
        ? round1(perfMem.usedJSHeapSize / (1024 * 1024))
        : null,
    jsHeapLimitMb:
      perfMem && typeof perfMem.jsHeapSizeLimit === 'number'
        ? round1(perfMem.jsHeapSizeLimit / (1024 * 1024))
        : null,
  };
}

export function buildTelemetryReportJson(
  state: StackState,
  summary: StackTelemetrySummary,
  browser: BrowserTelemetry
): string {
  const redactedEnvSummary = state.nodeApps.map((app) => ({
    id: app.id,
    name: app.name,
    nodeVersion: app.nodeVersion,
    packageManager: app.packageManager,
    status: app.status,
    port: app.port,
    envKeys: app.envPairs.map((pair) => ({
      key: pair.key,
      redacted: SENSITIVE_KEY_PATTERN.test(pair.key),
    })),
  }));

  return JSON.stringify(
    {
      schema: 'sparkstackforge.telemetry.v1',
      app: { name: APP_NAME, version: APP_VERSION },
      exportedAt: new Date().toISOString(),
      stackTelemetry: summary,
      nodeEnvAudit: redactedEnvSummary,
      browserTelemetry: browser,
    },
    null,
    2
  );
}
