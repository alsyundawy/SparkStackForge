import type { RuntimeSource, ServiceId, StackState } from '../types/stack';

export const RUNTIME_SOURCE_OPTIONS: ReadonlyArray<{
  value: RuntimeSource;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'native',
    label: 'Native (Bundled)',
    shortLabel: 'Native',
    description: 'Uses pre-bundled binaries inside SparkStackForge.app/Contents/Resources',
  },
  {
    value: 'brew',
    label: 'Homebrew',
    shortLabel: 'Homebrew',
    description: 'Installs and runs from /opt/homebrew (Apple Silicon) or /usr/local (Intel)',
  },
  {
    value: 'github-pkg',
    label: 'GitHub PKG',
    shortLabel: 'GitHub PKG',
    description: 'Uses modular .pkg built via GitHub Actions under /opt/sparkstackforge',
  },
];

export function resolveServiceConfigPath(
  id: ServiceId,
  version: string,
  source: RuntimeSource = 'native'
): string {
  const phpBranch = version.match(/^(\d+\.\d+)/)?.[1] ?? '8.6';
  const map: Partial<Record<ServiceId, Record<RuntimeSource, string>>> = {
    nginx: {
      native: `/Applications/${APP_NAME}.app/Contents/Resources/etc/nginx/nginx.conf`,
      brew: '/opt/homebrew/etc/nginx/nginx.conf',
      'github-pkg': '/opt/sparkstackforge/etc/nginx/nginx.conf',
    },
    apache: {
      native: `/Applications/${APP_NAME}.app/Contents/Resources/etc/httpd/httpd.conf`,
      brew: '/opt/homebrew/etc/httpd/httpd.conf',
      'github-pkg': '/opt/sparkstackforge/etc/httpd/httpd.conf',
    },
    php: {
      native: `/Applications/${APP_NAME}.app/Contents/Resources/etc/php/${phpBranch}/php.ini`,
      brew: `/opt/homebrew/etc/php/${phpBranch}/php.ini`,
      'github-pkg': `/opt/sparkstackforge/etc/php/${phpBranch}/php.ini`,
    },
    mysql: {
      native: `/Applications/${APP_NAME}.app/Contents/Resources/etc/mysql/my.cnf`,
      brew: '/opt/homebrew/etc/my.cnf',
      'github-pkg': '/opt/sparkstackforge/etc/mysql/my.cnf',
    },
    node: {
      native: `/Applications/${APP_NAME}.app/Contents/Resources/etc/node/runtime.json`,
      brew: '/opt/homebrew/etc/node/runtime.json',
      'github-pkg': '/opt/sparkstackforge/etc/node/runtime.json',
    },
  };
  return map[id]?.[source] ?? `/Applications/${APP_NAME}.app/Contents/Resources/etc/${id}`;
}

export const APP_NAME = 'SparkStackForge';
export const APP_VERSION = '1.1.4';

export const APP_ICON_PATH =
  '/src/assets/images/stackforge_app_icon_1797667373692.jpg';

export const STORAGE_KEY = 'sparkstackforge-state-v1';
export const LEGACY_STORAGE_KEY = 'stackforge-state-v1';

export const PHP_MAJOR_MINOR_OPTIONS = [
  '8.6',
  '8.5',
  '8.4',
  '8.3',
  '8.2',
  '8.1',
] as const;

/**
 * Verified Node.js LTS release lines (20–26) as of December 2026:
 * - 26.15.1 LTS (Lithium) — Active LTS (CVE-2026-143945 patched)
 * - 24.24.0 LTS (Krypton) — Maintenance LTS (CVE-2026-143884 patched)
 * - 22.24.0 LTS (Jod)     — Maintenance LTS (Dec 2026 TLS/undici security release)
 * - 20.20.2 (EOL) (Iron)  — End-of-Life Apr 30, 2026 (legacy compatibility only)
 */
export const NODE_LTS_OPTIONS = [
  '26.15.1 LTS',
  '24.24.0 LTS',
  '22.24.0 LTS',
  '20.20.2 (EOL)',
] as const;

export const NODE_LEGACY_VERSION_MAP: Record<string, string> = {
  '24.13.0 LTS': '24.24.0 LTS',
  '22.22.0 LTS': '22.24.0 LTS',
  '20.20.2': '20.20.2 (EOL)',
};

/**
 * Verified Python 3.10–3.15 patch releases as of December 2026 (python.org):
 * - 3.15.3 — Current stable feature release
 * - 3.14.11 — Active maintenance
 * - 3.13.18 / 3.12.16 / 3.11.18 — Security fixes only
 * - 3.10.22 (EOL) — Final EOL release (Oct 2026)
 */
export const PYTHON_VERSION_OPTIONS = [
  '3.15.3',
  '3.14.11',
  '3.13.18',
  '3.12.16',
  '3.11.18',
  '3.10.22 (EOL)',
] as const;

export const YARN_VERSION_OPTIONS = ['4.19.0', '1.22.22'] as const;
export const NPM_VERSION = '11.21.3';

/**
 * Verified MySQL 5.7–9.7 release lines as of December 2026 (dev.mysql.com / Oracle):
 * - 9.7.4 LTS     — Latest LTS (Oct 2026, active Premier Support)
 * - 9.7.2 LTS     — Previous 9.7 LTS maintenance release (Jul 2026)
 * - 8.4.13 LTS    — Active LTS branch (widely deployed bridge release)
 * - 8.0.46 (EOL)  — Final MySQL 8.0 release (EOL Apr 2026, legacy only)
 * - 5.7.44 (EOL)  — Final MySQL 5.7 release (EOL Oct 2023, legacy archive only)
 */
export const MYSQL_VERSION_OPTIONS = [
  '9.7.4 LTS',
  '9.7.2 LTS',
  '8.4.13 LTS',
  '8.0.46 (EOL)',
  '5.7.44 (EOL)',
] as const;

export const MYSQL_LEGACY_VERSION_MAP: Record<string, string> = {
  '8.4.12 LTS': '8.4.13 LTS',
  '8.0.45': '8.0.46 (EOL)',
  '5.7': '5.7.44 (EOL)',
};

export const DEFAULT_STACK_STATE: StackState = {
  services: [
    {
      id: 'nginx',
      name: 'Nginx',
      subtitle: 'Stable HTTP/2 & reverse proxy server',
      status: 'running',
      version: '1.30.9',
      availableVersions: ['1.30.9', '1.31.11', '1.28.4'],
      source: 'native',
      port: 80,
      sslPort: 443,
      autoStart: true,
      pid: 4128,
      memoryMb: 28,
      cpuPercent: 0.4,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/nginx/nginx.conf',
      dataPath: '/Users/dev/Sites',
      logLines: [
        '2026-12-19 08:14:02 [notice] nginx/1.30.9 (stable) built for macOS 12.0+ (arm64/x86_64)',
        '2026-12-19 08:14:02 [notice] start worker processes: 4',
        '2026-12-19 08:18:45 [info] 127.0.0.1 GET /dashboard HTTP/2.0 200 18.4kb',
        '2026-12-19 08:21:11 [info] TLSv1.3 handshake completed for app.test (ECDSA P-256)',
      ],
    },
    {
      id: 'apache',
      name: 'Apache HTTP Server',
      subtitle: '.htaccess, mod_rewrite & HTTP/2 engine',
      status: 'stopped',
      version: '2.4.72',
      availableVersions: ['2.4.72', '2.4.66'],
      source: 'native',
      port: 8080,
      sslPort: 8443,
      autoStart: false,
      pid: null,
      memoryMb: 0,
      cpuPercent: 0,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/httpd/httpd.conf',
      dataPath: '/Users/dev/Sites',
      logLines: [
        '2026-12-19 07:55:10 [mpm_event:notice] AH00489: Apache/2.4.72 configured (HTTP/2 patched)',
        '2026-12-19 07:58:02 [core:notice] AH00094: Stop signal received, exiting cleanly',
      ],
    },
    {
      id: 'php',
      name: 'PHP-FPM',
      subtitle: 'FastCGI runtime (PHP 8.1–8.6) with OPcache',
      status: 'running',
      version: '8.6.1',
      availableVersions: ['8.6.1', '8.5.14', '8.4.29', '8.3.38', '8.2.37', '8.1.34'],
      source: 'native',
      port: 9000,
      autoStart: true,
      pid: 4195,
      memoryMb: 94,
      cpuPercent: 0.9,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/php/8.6/php.ini',
      dataPath: '/Applications/SparkStackForge.app/Contents/Resources/var/run/php',
      logLines: [
        '[19-Dec-2026 08:14:03] NOTICE: fpm is running, pid 4195 (PHP 8.6.1)',
        '[19-Dec-2026 08:14:03] NOTICE: ready to handle connections (pool www, 127.0.0.1:9000)',
        '[19-Dec-2026 08:19:01] NOTICE: OPcache memory usage 24.2MB / 256.0MB',
      ],
    },
    {
      id: 'node',
      name: 'Node.js Runtime',
      subtitle: 'Managed JavaScript & TypeScript apps (LTS 20–26)',
      status: 'running',
      version: '26.15.1 LTS',
      availableVersions: [...NODE_LTS_OPTIONS],
      source: 'native',
      port: 3001,
      autoStart: true,
      pid: 4312,
      memoryMb: 142,
      cpuPercent: 1.3,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/node/runtime.json',
      dataPath: '/Users/dev/Sites/api-server',
      logLines: [
        '2026-12-19 08:14:04 [node] Runtime v26.15.1 LTS active (arm64/x86_64 universal)',
        '2026-12-19 08:14:05 [pkg] npm 11.21.3 · Yarn 4.19.0 ready (corepack enabled)',
        '2026-12-19 08:14:06 [api.test] Express server listening on http://127.0.0.1:3001',
      ],
    },
    {
      id: 'python',
      name: 'Python Runtime',
      subtitle: 'WSGI / ASGI apps (Python 3.10–3.15) with venv',
      status: 'stopped',
      version: '3.15.3',
      availableVersions: [...PYTHON_VERSION_OPTIONS],
      port: 8000,
      autoStart: false,
      pid: null,
      memoryMb: 0,
      cpuPercent: 0,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/python/pyenv.cfg',
      dataPath: '/Users/dev/Sites/python-apps',
      logLines: [
        '2026-12-19 08:12:00 [python] Detected Python 3.15.3 (3.10–3.15 matrix ready)',
        '2026-12-19 08:12:00 [python] Virtualenv & pip ready for Django / FastAPI / Flask',
      ],
    },
    {
      id: 'mysql',
      name: 'MySQL Server',
      subtitle: 'MySQL 5.7–9.7 (9.7 LTS default & 8.4 LTS)',
      status: 'running',
      version: '9.7.4 LTS',
      availableVersions: [...MYSQL_VERSION_OPTIONS],
      source: 'native',
      port: 3306,
      autoStart: true,
      pid: 4251,
      memoryMb: 286,
      cpuPercent: 0.7,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/mysql/my.cnf',
      dataPath: '/Users/dev/Library/Application Support/SparkStackForge/mysql',
      logLines: [
        '2026-12-19T08:14:03.112Z 0 [System] mysqld 9.7.4 LTS starting as process 4251',
        '2026-12-19T08:14:04.008Z 0 [System] InnoDB initialization complete (buffer pool 256MB)',
        '2026-12-19T08:14:04.220Z 0 [System] ready for connections. Port: 3306, socket: mysql.sock',
      ],
    },
    {
      id: 'dns',
      name: 'DNS Resolver',
      subtitle: 'dnsmasq wildcard .test & local zone records',
      status: 'running',
      version: '2.90',
      availableVersions: ['2.90', '2.89'],
      port: 5354,
      autoStart: true,
      pid: 4088,
      memoryMb: 12,
      cpuPercent: 0.1,
      configPath: '/Applications/SparkStackForge.app/Contents/Resources/etc/dnsmasq/dnsmasq.conf',
      dataPath: '/etc/resolver/test',
      logLines: [
        '2026-12-19 08:14:01 dnsmasq[4088]: started, version 2.90 cachesize 1000',
        '2026-12-19 08:14:01 dnsmasq[4088]: using nameserver 1.1.1.1#53 for upstream',
        '2026-12-19 08:18:44 dnsmasq[4088]: query[A] app.test from 127.0.0.1 -> 127.0.0.1',
      ],
    },
    {
      id: 'ssl',
      name: 'Local SSL Authority',
      subtitle: 'macOS Keychain CA (397-day leaf policy)',
      status: 'running',
      version: '3.5.0',
      availableVersions: ['3.5.0', '3.4.1'],
      port: 443,
      autoStart: true,
      pid: null,
      memoryMb: 0,
      cpuPercent: 0,
      configPath: '/Users/dev/Library/Application Support/SparkStackForge/ssl/rootCA.pem',
      dataPath: '/Users/dev/Library/Application Support/SparkStackForge/ssl/certs',
      logLines: [
        '2026-12-19 08:14:00 [ssl] Loaded SparkStackForge Local Root CA (valid until 2036-12-19)',
        '2026-12-19 08:14:00 [ssl] 3 leaf certificates comply with macOS 398-day TLS lifetime limit',
      ],
    },
  ],
  vhosts: [
    {
      id: 'vh-app',
      domain: 'app.test',
      aliases: ['www.app.test'],
      engine: 'nginx',
      documentRoot: '/Users/dev/Sites/app/public',
      phpVersion: '8.6',
      sslEnabled: true,
      sslCertId: 'cert-app',
      forceHttps: true,
      http2: true,
      enabled: true,
      createdAt: '2026-11-12',
    },
    {
      id: 'vh-legacy',
      domain: 'portal.test',
      aliases: ['admin.portal.test'],
      engine: 'apache',
      documentRoot: '/Users/dev/Sites/portal/web',
      phpVersion: '8.2',
      sslEnabled: true,
      sslCertId: 'cert-portal',
      forceHttps: true,
      http2: true,
      enabled: true,
      createdAt: '2026-11-28',
    },
    {
      id: 'vh-api',
      domain: 'api.test',
      aliases: [],
      engine: 'proxy',
      documentRoot: '/Users/dev/Sites/api-server',
      phpVersion: 'none',
      proxyTargetPort: 3001,
      sslEnabled: true,
      sslCertId: 'cert-api',
      forceHttps: true,
      http2: true,
      enabled: true,
      createdAt: '2026-12-03',
    },
    {
      id: 'vh-docs',
      domain: 'docs.test',
      aliases: [],
      engine: 'nginx',
      documentRoot: '/Users/dev/Sites/docs/dist',
      phpVersion: 'none',
      sslEnabled: false,
      forceHttps: false,
      http2: false,
      enabled: false,
      createdAt: '2026-12-10',
    },
  ],
  dnsRecords: [
    {
      id: 'dns-wildcard',
      host: '*.test',
      type: 'A',
      value: '127.0.0.1',
      ttl: 60,
      enabled: true,
      comment: 'Wildcard loopback for all local virtual hosts',
    },
    {
      id: 'dns-v6',
      host: '*.test',
      type: 'AAAA',
      value: '::1',
      ttl: 60,
      enabled: true,
      comment: 'IPv6 loopback resolution',
    },
    {
      id: 'dns-www',
      host: 'www.app.test',
      type: 'CNAME',
      value: 'app.test',
      ttl: 300,
      enabled: true,
      comment: 'Primary application alias',
    },
    {
      id: 'dns-mail',
      host: 'mail.test',
      type: 'MX',
      value: '10 mailhog.test',
      ttl: 300,
      enabled: true,
      comment: 'Local mail capture relay',
    },
    {
      id: 'dns-spf',
      host: 'app.test',
      type: 'TXT',
      value: 'v=spf1 ip4:127.0.0.1 -all',
      ttl: 300,
      enabled: true,
      comment: 'Local development SPF verification record',
    },
  ],
  rootCa: {
    commonName: 'SparkStackForge Local Development CA',
    organization: 'SparkStackForge Local',
    country: 'ID',
    validityYears: 10,
    trustedInSystemKeychain: true,
    certPath: '/Users/dev/Library/Application Support/SparkStackForge/ssl/rootCA.pem',
  },
  certificates: [
    {
      id: 'cert-app',
      commonName: 'app.test',
      sans: ['app.test', '*.app.test', 'www.app.test'],
      algorithm: 'ECDSA-P256',
      issuedAt: '2026-11-12',
      expiresAt: '2027-12-14',
      status: 'valid',
      trustedInKeychain: true,
      serial: '4A:91:F2:0C:88:1D',
    },
    {
      id: 'cert-portal',
      commonName: 'portal.test',
      sans: ['portal.test', 'admin.portal.test'],
      algorithm: 'RSA-2048',
      issuedAt: '2026-11-28',
      expiresAt: '2027-12-30',
      status: 'valid',
      trustedInKeychain: true,
      serial: '7C:22:0B:D4:31:09',
    },
    {
      id: 'cert-api',
      commonName: 'api.test',
      sans: ['api.test', 'ws.api.test'],
      algorithm: 'ECDSA-P256',
      issuedAt: '2026-01-10',
      expiresAt: '2027-01-10',
      status: 'expiring',
      trustedInKeychain: true,
      serial: '1F:E8:44:61:A2:90',
    },
  ],
  nodeApps: [
    {
      id: 'node-api',
      name: 'Core API Server',
      framework: 'Express',
      nodeVersion: '26.15.1 LTS',
      packageManager: 'npm',
      yarnVersion: '4.19.0',
      directory: '/Users/dev/Sites/api-server',
      entryCommand: 'node dist/server.js',
      port: 3001,
      status: 'running',
      domain: 'api.test',
      envPairs: [
        { key: 'NODE_ENV', value: 'development' },
        { key: 'DB_HOST', value: '127.0.0.1' },
        { key: 'DB_PORT', value: '3306' },
      ],
      packages: [
        { name: 'express', current: '4.21.1', latest: '4.21.2', kind: 'dependencies' },
        { name: 'cors', current: '2.8.5', latest: '2.8.5', kind: 'dependencies' },
        { name: 'dotenv', current: '16.4.7', latest: '17.2.3', kind: 'dependencies' },
        { name: 'mysql2', current: '3.11.4', latest: '3.12.0', kind: 'dependencies' },
        { name: 'tsx', current: '4.19.2', latest: '4.21.0', kind: 'devDependencies' },
      ],
    },
    {
      id: 'node-web',
      name: 'Storefront SSR',
      framework: 'Next.js',
      nodeVersion: '24.24.0 LTS',
      packageManager: 'yarn',
      yarnVersion: '4.19.0',
      directory: '/Users/dev/Sites/storefront',
      entryCommand: 'yarn dev --port 3002',
      port: 3002,
      status: 'stopped',
      domain: 'store.test',
      envPairs: [
        { key: 'NODE_ENV', value: 'development' },
        { key: 'API_BASE', value: 'https://api.test' },
      ],
      packages: [
        { name: 'next', current: '15.2.0', latest: '15.5.4', kind: 'dependencies' },
        { name: 'react', current: '19.0.1', latest: '19.0.1', kind: 'dependencies' },
        { name: 'tailwindcss', current: '4.1.0', latest: '4.3.3', kind: 'devDependencies' },
        { name: 'typescript', current: '5.8.2', latest: '5.9.3', kind: 'devDependencies' },
      ],
    },
  ],
  installedScripts: [],
  mysqlTables: [
    {
      id: 'tbl-users',
      dbName: 'app_local',
      name: 'users',
      engine: 'InnoDB',
      columns: [
        { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI' },
        { name: 'name', type: 'VARCHAR(120)', nullable: false },
        { name: 'email', type: 'VARCHAR(190)', nullable: false, key: 'UNI' },
        { name: 'role', type: 'VARCHAR(32)', nullable: false, defaultValue: 'member' },
        { name: 'status', type: 'VARCHAR(24)', nullable: false, defaultValue: 'active' },
      ],
      rows: [
        { id: 1, name: 'Aulia Pratama', email: 'aulia@app.test', role: 'admin', status: 'active' },
        { id: 2, name: 'Raka Wijaya', email: 'raka@app.test', role: 'editor', status: 'active' },
        { id: 3, name: 'Sinta Lestari', email: 'sinta@app.test', role: 'member', status: 'invited' },
      ],
    },
    {
      id: 'tbl-settings',
      dbName: 'app_local',
      name: 'settings',
      engine: 'InnoDB',
      columns: [
        { name: 'id', type: 'INT UNSIGNED', nullable: false, key: 'PRI' },
        { name: 'option_key', type: 'VARCHAR(100)', nullable: false, key: 'UNI' },
        { name: 'option_value', type: 'TEXT', nullable: true },
      ],
      rows: [
        { id: 1, option_key: 'site_name', option_value: 'SparkStackForge Local App' },
        { id: 2, option_key: 'timezone', option_value: 'Asia/Jakarta' },
        { id: 3, option_key: 'maintenance_mode', option_value: 'off' },
      ],
    },
    {
      id: 'tbl-pages',
      dbName: 'portal_cms',
      name: 'pages',
      engine: 'InnoDB',
      columns: [
        { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI' },
        { name: 'slug', type: 'VARCHAR(120)', nullable: false, key: 'UNI' },
        { name: 'title', type: 'VARCHAR(180)', nullable: false },
        { name: 'published', type: 'TINYINT(1)', nullable: false, defaultValue: '1' },
      ],
      rows: [
        { id: 1, slug: 'home', title: 'Welcome Portal', published: 1 },
        { id: 2, slug: 'docs', title: 'Developer Handbook', published: 1 },
      ],
    },
    {
      id: 'tbl-events',
      dbName: 'events_sandbox',
      name: 'events',
      engine: 'InnoDB',
      columns: [
        { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI' },
        { name: 'event_name', type: 'VARCHAR(120)', nullable: false, key: 'MUL' },
        { name: 'source', type: 'VARCHAR(64)', nullable: false },
      ],
      rows: [
        { id: 1, event_name: 'user.login', source: 'api.test' },
        { id: 2, event_name: 'ssl.renewed', source: 'system' },
      ],
    },
  ],
  databases: [
    {
      id: 'db-app',
      name: 'app_local',
      charset: 'utf8mb4',
      collation: 'utf8mb4_unicode_ci',
      sizeMb: 42.6,
      tablesCount: 28,
      createdAt: '2026-11-12',
    },
    {
      id: 'db-portal',
      name: 'portal_cms',
      charset: 'utf8mb4',
      collation: 'utf8mb4_0900_ai_ci',
      sizeMb: 118.4,
      tablesCount: 54,
      createdAt: '2026-11-28',
    },
    {
      id: 'db-analytics',
      name: 'events_sandbox',
      charset: 'utf8mb4',
      collation: 'utf8mb4_unicode_ci',
      sizeMb: 14.2,
      tablesCount: 9,
      createdAt: '2026-12-08',
    },
  ],
  mysqlUsers: [
    {
      id: 'usr-root',
      username: 'root',
      host: '127.0.0.1',
      databases: ['*'],
      privileges: 'ALL PRIVILEGES',
      authPlugin: 'caching_sha2_password',
    },
    {
      id: 'usr-app',
      username: 'app_user',
      host: '127.0.0.1',
      databases: ['app_local', 'events_sandbox'],
      privileges: 'READ & WRITE',
      authPlugin: 'caching_sha2_password',
    },
  ],
  mysqlSettings: {
    bindAddress: '127.0.0.1',
    maxConnections: 150,
    innodbBufferPoolMb: 256,
    slowQueryLog: true,
    sqlMode: 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION',
  },
  phpSettings: {
    memoryLimit: '512M',
    uploadMaxFilesize: '64M',
    postMaxSize: '64M',
    maxExecutionTime: 120,
    displayErrors: true,
    opcacheEnabled: true,
    xdebugEnabled: false,
    timezone: 'Asia/Jakarta',
  },
  dnsSettings: {
    tld: 'test',
    listenAddress: '127.0.0.1',
    upstreamServers: ['1.1.1.1', '8.8.8.8'],
    wildcardEnabled: true,
    cacheSize: 1000,
  },
  dmgConfig: {
    appName: 'SparkStackForge',
    bundleId: 'com.sparkstackforge.macos',
    version: APP_VERSION,
    buildNumber: '114',
    minMacOS: '12.0',
    architectures: 'universal',
    volumeName: 'SparkStackForge Universal',
    signingIdentity: 'Developer ID Application: Local Stack Builder',
    notarize: false,
    compression: 'UDZO',
    includeHomebrewFallback: true,
    bundleModularPkgs: true,
    githubRepo: 'sparkstackforge/sparkstackforge',
    installLaunchAgents: true,
    defaultTld: 'test',
    rootPath: '/Users/dev/Sites',
    includeSampleSite: true,
  },
};
