import type {
  DnsRecord,
  DmgBuildConfig,
  MysqlDatabase,
  MysqlTable,
  MysqlUser,
  NodeApp,
  RootCaConfig,
  ScriptCatalogItem,
  SslCertificate,
  StackState,
  VirtualHost,
} from '../types/stack';
import { APP_NAME, APP_VERSION } from '../data/defaults';

/** macOS 12+ & modern browser maximum TLS leaf certificate lifetime (Apple HT211025: 398 days). */
export const MACOS_MAX_LEAF_CERT_DAYS = 397;

function sanitizeConfigLine(value: string): string {
  return value.replace(/[\r\n\0]/g, '').trim();
}

function sanitizeQuotedValue(value: string): string {
  return sanitizeConfigLine(value).replace(/["`;]/g, '');
}

function sanitizeShellValue(value: string): string {
  return sanitizeConfigLine(value).replace(/['"`$\\;&|<>]/g, '');
}

function sanitizeSqlIdentifier(value: string): string {
  return sanitizeConfigLine(value).replace(/`/g, '').replace(/[^a-zA-Z0-9_*]/g, '');
}

function sanitizeSqlString(value: string): string {
  return sanitizeConfigLine(value).replace(/'/g, "''");
}

export function sanitizeXml(value: string): string {
  return sanitizeConfigLine(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeFilenameSegment(value: string): string {
  const cleaned = sanitizeConfigLine(value)
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '-');
  return cleaned.replace(/^[.-]+/, '') || 'sparkstackforge-file';
}

export function generateNginxVhostConfig(vhost: VirtualHost, sslDir: string): string {
  const safeDomain = sanitizeQuotedValue(vhost.domain);
  const safeAliases = vhost.aliases.map((a) => sanitizeQuotedValue(a)).filter(Boolean);
  const serverNames = [safeDomain, ...safeAliases].join(' ');
  const safeSslDir = sanitizeQuotedValue(sslDir);
  const safeDocRoot = sanitizeQuotedValue(vhost.documentRoot);
  const certFile = `${safeSslDir}/${sanitizeFilenameSegment(safeDomain)}.pem`;
  const keyFile = `${safeSslDir}/${sanitizeFilenameSegment(safeDomain)}-key.pem`;
  const http2Directive = vhost.http2 ? ' http2' : '';

  const locationBlock =
    vhost.engine === 'proxy'
      ? [
          '    location / {',
          `        proxy_pass http://127.0.0.1:${vhost.proxyTargetPort ?? 3001};`,
          '        proxy_http_version 1.1;',
          '        proxy_set_header Upgrade $http_upgrade;',
          '        proxy_set_header Connection "upgrade";',
          '        proxy_set_header Host $host;',
          '        proxy_set_header X-Real-IP $remote_addr;',
          '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
          '        proxy_set_header X-Forwarded-Proto $scheme;',
          '    }',
        ].join('\n')
      : vhost.phpVersion !== 'none'
        ? [
            '    index index.php index.html;',
            '    location / {',
            '        try_files $uri $uri/ /index.php?$query_string;',
            '    }',
            '',
            '    location ~ \\.php$ {',
            '        fastcgi_pass 127.0.0.1:9000;',
            '        fastcgi_index index.php;',
            '        include fastcgi_params;',
            '        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;',
            '    }',
          ].join('\n')
        : [
            '    index index.html;',
            '    location / {',
            '        try_files $uri $uri/ /index.html;',
            '    }',
          ].join('\n');

  if (!vhost.sslEnabled) {
    return [
      `# Virtual Host: ${safeDomain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
      'server {',
      '    listen 80;',
      '    listen [::]:80;',
      `    server_name ${serverNames};`,
      vhost.engine !== 'proxy' ? `    root "${safeDocRoot}";` : '',
      '',
      locationBlock,
      '}',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  const redirectBlock = vhost.forceHttps
    ? [
        'server {',
        '    listen 80;',
        '    listen [::]:80;',
        `    server_name ${serverNames};`,
        '    return 301 https://$host$request_uri;',
        '}',
        '',
      ].join('\n')
    : '';

  return [
    `# Virtual Host: ${safeDomain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
    redirectBlock + 'server {',
    `    listen 443 ssl${http2Directive};`,
    `    listen [::]:443 ssl${http2Directive};`,
    `    server_name ${serverNames};`,
    vhost.engine !== 'proxy' ? `    root "${safeDocRoot}";` : '',
    '',
    `    ssl_certificate "${certFile}";`,
    `    ssl_certificate_key "${keyFile}";`,
    '    ssl_protocols TLSv1.2 TLSv1.3;',
    '    ssl_prefer_server_ciphers on;',
    '',
    locationBlock,
    '}',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

export function generateApacheVhostConfig(vhost: VirtualHost, sslDir: string): string {
  const safeDomain = sanitizeQuotedValue(vhost.domain);
  const safeAliases = vhost.aliases.map((a) => sanitizeQuotedValue(a)).filter(Boolean);
  const aliasLine =
    safeAliases.length > 0 ? `    ServerAlias ${safeAliases.join(' ')}` : null;
  const safeSslDir = sanitizeQuotedValue(sslDir);
  const safeDocRoot = sanitizeQuotedValue(vhost.documentRoot);
  const certFile = `${safeSslDir}/${sanitizeFilenameSegment(safeDomain)}.pem`;
  const keyFile = `${safeSslDir}/${sanitizeFilenameSegment(safeDomain)}-key.pem`;

  const bodyLines =
    vhost.engine === 'proxy'
      ? [
          '    ProxyPreserveHost On',
          `    ProxyPass / http://127.0.0.1:${vhost.proxyTargetPort ?? 3001}/`,
          `    ProxyPassReverse / http://127.0.0.1:${vhost.proxyTargetPort ?? 3001}/`,
        ]
      : [
          `    DocumentRoot "${safeDocRoot}"`,
          `    <Directory "${safeDocRoot}">`,
          '        Options Indexes FollowSymLinks',
          '        AllowOverride All',
          '        Require all granted',
          '    </Directory>',
          ...(vhost.phpVersion !== 'none'
            ? [
                '    <FilesMatch "\\.php$">',
                '        SetHandler "proxy:fcgi://127.0.0.1:9000"',
                '    </FilesMatch>',
              ]
            : []),
        ];

  const httpBlock = [
    `# Virtual Host: ${safeDomain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
    '<VirtualHost *:8080>',
    `    ServerName ${safeDomain}`,
    ...(aliasLine ? [aliasLine] : []),
    ...(vhost.sslEnabled && vhost.forceHttps
      ? [
          '    RewriteEngine On',
          '    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
        ]
      : bodyLines),
    '</VirtualHost>',
  ].join('\n');

  if (!vhost.sslEnabled) {
    return httpBlock;
  }

  const httpsBlock = [
    '',
    '<VirtualHost *:8443>',
    `    ServerName ${safeDomain}`,
    ...(aliasLine ? [aliasLine] : []),
    vhost.http2 ? '    Protocols h2 http/1.1' : '    Protocols http/1.1',
    '    SSLEngine on',
    '    SSLProtocol -all +TLSv1.2 +TLSv1.3',
    `    SSLCertificateFile "${certFile}"`,
    `    SSLCertificateKeyFile "${keyFile}"`,
    ...bodyLines,
    '</VirtualHost>',
  ].join('\n');

  return `${httpBlock}\n${httpsBlock}`;
}

export function generateNginxMainConfig(state: StackState): string {
  const nginx = state.services.find((s) => s.id === 'nginx');
  const activeVhosts = state.vhosts.filter(
    (v) => v.enabled && (v.engine === 'nginx' || v.engine === 'proxy')
  );
  const sslDir = state.services.find((s) => s.id === 'ssl')?.dataPath ?? '/etc/ssl';

  return [
    `# Generated by ${APP_NAME} ${APP_VERSION} for macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures})`,
    `# Nginx ${nginx?.version ?? '1.30.9'} (stable)`,
    'worker_processes auto;',
    'events {',
    '    worker_connections 1024;',
    '}',
    '',
    'http {',
    '    include mime.types;',
    '    default_type application/octet-stream;',
    '    server_tokens off;',
    '    sendfile on;',
    '    keepalive_timeout 65;',
    '    client_max_body_size 64m;',
    '    gzip on;',
    '',
    activeVhosts.length > 0
      ? activeVhosts.map((v) => generateNginxVhostConfig(v, sslDir)).join('\n\n')
      : '# No active Nginx virtual hosts configured.',
    '}',
  ].join('\n');
}

export function generateApacheMainConfig(state: StackState): string {
  const apache = state.services.find((s) => s.id === 'apache');
  const activeVhosts = state.vhosts.filter(
    (v) => v.enabled && v.engine === 'apache'
  );
  const sslDir = state.services.find((s) => s.id === 'ssl')?.dataPath ?? '/etc/ssl';

  return [
    `# Generated by ${APP_NAME} ${APP_VERSION} for macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures})`,
    `# Apache HTTP Server ${apache?.version ?? '2.4.72'}`,
    `Listen ${apache?.port ?? 8080}`,
    `Listen ${apache?.sslPort ?? 8443}`,
    'ServerName localhost',
    'ServerTokens Prod',
    'ServerSignature Off',
    'LoadModule rewrite_module libexec/apache2/mod_rewrite.so',
    'LoadModule ssl_module libexec/apache2/mod_ssl.so',
    'LoadModule http2_module libexec/apache2/mod_http2.so',
    'LoadModule proxy_module libexec/apache2/mod_proxy.so',
    'LoadModule proxy_fcgi_module libexec/apache2/mod_proxy_fcgi.so',
    'LoadModule proxy_http_module libexec/apache2/mod_proxy_http.so',
    '',
    activeVhosts.length > 0
      ? activeVhosts.map((v) => generateApacheVhostConfig(v, sslDir)).join('\n\n')
      : '# No active Apache virtual hosts configured.',
  ].join('\n');
}

export function generatePhpIni(state: StackState): string {
  const php = state.services.find((s) => s.id === 'php');
  const p = state.phpSettings;
  return [
    `; ${APP_NAME} ${APP_VERSION} php.ini — PHP ${sanitizeConfigLine(php?.version ?? '8.6.1')}`,
    '[PHP]',
    `memory_limit = ${sanitizeConfigLine(p.memoryLimit)}`,
    `upload_max_filesize = ${sanitizeConfigLine(p.uploadMaxFilesize)}`,
    `post_max_size = ${sanitizeConfigLine(p.postMaxSize)}`,
    `max_execution_time = ${Number(p.maxExecutionTime) || 120}`,
    `display_errors = ${p.displayErrors ? 'On' : 'Off'}`,
    'error_reporting = E_ALL',
    'expose_php = Off',
    `date.timezone = ${sanitizeConfigLine(p.timezone)}`,
    '',
    '[opcache]',
    `opcache.enable = ${p.opcacheEnabled ? '1' : '0'}`,
    'opcache.memory_consumption = 256',
    'opcache.validate_timestamps = 1',
    'opcache.revalidate_freq = 2',
    '',
    '[xdebug]',
    `xdebug.mode = ${p.xdebugEnabled ? 'debug,develop' : 'off'}`,
    'xdebug.client_port = 9003',
  ].join('\n');
}

export function generateMysqlConfig(state: StackState): string {
  const mysql = state.services.find((s) => s.id === 'mysql');
  const m = state.mysqlSettings;
  return [
    `# ${APP_NAME} ${APP_VERSION} my.cnf — MySQL ${sanitizeConfigLine(mysql?.version ?? '9.7.4 LTS')}`,
    '[mysqld]',
    `port = ${mysql?.port ?? 3306}`,
    `bind-address = ${sanitizeConfigLine(m.bindAddress)}`,
    `datadir = "${sanitizeQuotedValue(mysql?.dataPath ?? '/var/lib/mysql')}"`,
    `max_connections = ${Number(m.maxConnections) || 150}`,
    `innodb_buffer_pool_size = ${Number(m.innodbBufferPoolMb) || 256}M`,
    `slow_query_log = ${m.slowQueryLog ? '1' : '0'}`,
    `sql_mode = "${sanitizeQuotedValue(m.sqlMode)}"`,
    'character-set-server = utf8mb4',
    'collation-server = utf8mb4_unicode_ci',
  ].join('\n');
}

export function generateMysqlInitSql(
  databases: MysqlDatabase[],
  users: MysqlUser[]
): string {
  const dbLines = databases.map(
    (db) =>
      `CREATE DATABASE IF NOT EXISTS \`${sanitizeSqlIdentifier(db.name)}\` CHARACTER SET ${db.charset} COLLATE ${sanitizeSqlIdentifier(db.collation)};`
  );

  const userLines = users
    .filter((u) => u.username !== 'root')
    .flatMap((u) => {
      const safeUser = sanitizeSqlString(u.username);
      const safeHost = sanitizeSqlString(u.host);
      const priv =
        u.privileges === 'READ ONLY'
          ? 'SELECT'
          : u.privileges === 'READ & WRITE'
            ? 'SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX'
            : 'ALL PRIVILEGES';
      const grants = u.databases.map((dbName) => {
        const target = dbName === '*' ? '*.*' : `\`${sanitizeSqlIdentifier(dbName)}\`.*`;
        return `GRANT ${priv} ON ${target} TO '${safeUser}'@'${safeHost}';`;
      });
      return [
        `-- Set a strong password before executing this statement locally:`,
        `CREATE USER IF NOT EXISTS '${safeUser}'@'${safeHost}' IDENTIFIED WITH ${u.authPlugin} BY 'REPLACE_WITH_LOCAL_PASSWORD';`,
        ...grants,
      ];
    });

  return [
    `-- ${APP_NAME} ${APP_VERSION} MySQL Initialization Script`,
    ...dbLines,
    '',
    ...userLines,
    'FLUSH PRIVILEGES;',
  ].join('\n');
}

export function generateMysqlResetPasswordSql(
  username: string,
  host: string,
  newPassword: string,
  authPlugin: MysqlUser['authPlugin']
): string {
  const safeUser = sanitizeSqlString(username);
  const safeHost = sanitizeSqlString(host || '127.0.0.1');
  const safePass = newPassword.replace(/[\r\n\0]/g, '').replace(/'/g, "''");
  return [
    `-- ${APP_NAME} ${APP_VERSION} — Reset Password for '${safeUser}'@'${safeHost}'`,
    '-- Run in MySQL client as root (do not commit plaintext passwords to git):',
    `ALTER USER '${safeUser}'@'${safeHost}' IDENTIFIED WITH ${authPlugin} BY '${safePass}';`,
    'FLUSH PRIVILEGES;',
  ].join('\n');
}

function resolveMysqlFormula(version: string): string | null {
  if (version.startsWith('5.7')) return null;
  if (version.startsWith('8.0')) return 'mysql@8.0';
  if (version.startsWith('8.4')) return 'mysql@8.4';
  return 'mysql@9.7';
}

export function generateMysqlRootRecoveryScript(version = '9.7.4 LTS'): string {
  const formula = resolveMysqlFormula(version);
  const stopCmd = formula
    ? `brew services stop ${formula} || true`
    : 'pkill -f mysqld_safe || true';
  const startCmd = formula
    ? `brew services start ${formula}`
    : 'echo "Restart legacy MySQL 5.7.44 archive instance manually from /opt/sparkstackforge/mysql-5.7.44/bin/mysqld_safe."';
  const binLookup = formula
    ? `MYSQLD_SAFE="$(brew --prefix ${formula})/bin/mysqld_safe"`
    : 'MYSQLD_SAFE="/opt/sparkstackforge/mysql-5.7.44/bin/mysqld_safe"';
  const authClause = formula
    ? 'IDENTIFIED WITH caching_sha2_password'
    : 'IDENTIFIED WITH mysql_native_password';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# ${APP_NAME} ${APP_VERSION} — macOS MySQL ${sanitizeConfigLine(version)} Root Password Recovery`,
    'echo "1. Stopping active MySQL service..."',
    stopCmd,
    '',
    'echo "2. Starting MySQL safely without grant tables (loopback/socket only)..."',
    binLookup,
    '"${MYSQLD_SAFE}" --skip-grant-tables --skip-networking &',
    'MYSQL_PID=$!',
    'sleep 3',
    '',
    'echo "3. Enter a strong new local root password (input hidden):"',
    'read -rsp "New root password: " NEW_PW && echo',
    'if [[ ${#NEW_PW} -lt 8 ]]; then',
    '  echo "Password must be at least 8 characters." >&2',
    '  kill "${MYSQL_PID}" || true',
    '  exit 1',
    'fi',
    'ESCAPED_PW="${NEW_PW//\'/\'\'}"',
    'mysql -u root <<SQL',
    'FLUSH PRIVILEGES;',
    `ALTER USER 'root'@'localhost' ${authClause} BY '\${ESCAPED_PW}';`,
    `ALTER USER 'root'@'127.0.0.1' ${authClause} BY '\${ESCAPED_PW}';`,
    'FLUSH PRIVILEGES;',
    'SQL',
    'unset NEW_PW ESCAPED_PW',
    '',
    'echo "4. Stopping recovery process and restarting MySQL normally..."',
    'kill "${MYSQL_PID}" || true',
    'wait "${MYSQL_PID}" 2>/dev/null || true',
    startCmd,
    'echo "MySQL root password reset complete."',
  ].join('\n');
}

export function generateTableExportSql(table: MysqlTable): string {
  const safeDb = sanitizeSqlIdentifier(table.dbName);
  const safeTbl = sanitizeSqlIdentifier(table.name);
  const colDefs = table.columns.map((c) => {
    const nullClause = c.nullable ? 'NULL' : 'NOT NULL';
    const defClause =
      c.defaultValue !== undefined ? ` DEFAULT '${sanitizeSqlString(c.defaultValue)}'` : '';
    const keyClause = c.key === 'PRI' ? ' PRIMARY KEY' : c.key === 'UNI' ? ' UNIQUE' : '';
    return `  \`${sanitizeSqlIdentifier(c.name)}\` ${sanitizeConfigLine(c.type)} ${nullClause}${defClause}${keyClause}`;
  });
  const createStmt = [
    `-- ${APP_NAME} ${APP_VERSION} SQL Dump: \`${safeDb}\`.\`${safeTbl}\``,
    `CREATE TABLE IF NOT EXISTS \`${safeDb}\`.\`${safeTbl}\` (`,
    colDefs.join(',\n'),
    `) ENGINE=${table.engine} DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
  ].join('\n');

  if (table.rows.length === 0) {
    return createStmt;
  }

  const colNames = table.columns.map((c) => `\`${sanitizeSqlIdentifier(c.name)}\``).join(', ');
  const insertLines = table.rows.map((row) => {
    const vals = table.columns.map((c) => {
      const v = row[c.name];
      if (v === null || v === undefined) {
        return 'NULL';
      }
      if (typeof v === 'number' && Number.isFinite(v)) {
        return String(v);
      }
      return `'${sanitizeSqlString(String(v))}'`;
    });
    return `INSERT INTO \`${safeDb}\`.\`${safeTbl}\` (${colNames}) VALUES (${vals.join(', ')});`;
  });

  return `${createStmt}\n\n${insertLines.join('\n')}`;
}

export function generateTableExportCsv(table: MysqlTable): string {
  const escapeCsvCell = (raw: string | number | null | undefined): string => {
    if (raw === null || raw === undefined) {
      return '';
    }
    let str = String(raw);
    if (typeof raw === 'string' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = table.columns.map((c) => escapeCsvCell(c.name)).join(',');
  const body = table.rows.map((row) =>
    table.columns.map((c) => escapeCsvCell(row[c.name])).join(',')
  );
  return [header, ...body].join('\n');
}

export function generatePackageManagerCommand(
  app: Pick<NodeApp, 'directory' | 'packageManager' | 'yarnVersion'>,
  action: 'install' | 'update' | 'update-all' | 'switch-yarn' | 'enable-corepack',
  pkgName?: string
): string {
  const safeDir = sanitizeShellValue(app.directory);
  const safePkg = pkgName ? sanitizeShellValue(pkgName) : '';
  const pm = app.packageManager;
  const yarnVer = sanitizeShellValue(app.yarnVersion ?? '4.19.0');

  if (action === 'enable-corepack') {
    return `cd "${safeDir}" && corepack enable && corepack prepare yarn@${yarnVer} --activate`;
  }
  if (action === 'switch-yarn') {
    return `cd "${safeDir}" && corepack enable && corepack prepare yarn@${yarnVer} --activate && yarn install`;
  }
  if (action === 'update-all') {
    return pm === 'yarn'
      ? `cd "${safeDir}" && yarn up`
      : `cd "${safeDir}" && npm update`;
  }
  if (action === 'update') {
    return pm === 'yarn'
      ? `cd "${safeDir}" && yarn up ${safePkg}@latest`
      : `cd "${safeDir}" && npm install ${safePkg}@latest`;
  }
  return pm === 'yarn'
    ? `cd "${safeDir}" && yarn add ${safePkg}`
    : `cd "${safeDir}" && npm install ${safePkg}`;
}

export function generatePythonVenvScript(pythonVersion: string, appDir: string): string {
  const safeDir = sanitizeShellValue(appDir);
  const cleanVer = sanitizeConfigLine(pythonVersion).replace(/\s*\(EOL\)$/, '');
  const minorMatch = cleanVer.match(/^(\d+\.\d+)/);
  const minor = minorMatch ? minorMatch[1] : '3.15';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# ${APP_NAME} ${APP_VERSION} — Python ${cleanVer} virtualenv setup`,
    `PYTHON_BIN="$(command -v python${minor} || command -v python3)"`,
    `mkdir -p "${safeDir}"`,
    `"${'${PYTHON_BIN}'}" -m venv "${safeDir}/.venv"`,
    `"${safeDir}/.venv/bin/pip" install --upgrade pip setuptools wheel`,
    `echo "Activated Python ${cleanVer} venv at ${safeDir}/.venv"`,
  ].join('\n');
}

export function generateScriptInstallBash(
  item: ScriptCatalogItem,
  options: {
    domain: string;
    directory: string;
    dbName?: string;
    phpVersion?: string;
    runtimeVersion?: string;
  }
): string {
  const safeDomain = sanitizeConfigLine(options.domain);
  const safeDir = sanitizeShellValue(options.directory);
  const safeDb = options.dbName ? sanitizeSqlIdentifier(options.dbName) : '';
  const safePhp = sanitizeConfigLine(options.phpVersion ?? '8.6');
  const cmd = item.commandTemplate
    .replace(/\{\{DIR\}\}/g, safeDir)
    .replace(/\{\{DB\}\}/g, safeDb)
    .replace(/\{\{PHP\}\}/g, safePhp);

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# ${APP_NAME} ${APP_VERSION} — Install ${sanitizeConfigLine(item.name)} ${sanitizeConfigLine(item.version)}`,
    `# Domain: ${safeDomain} | Runtime: ${item.runtime} ${sanitizeConfigLine(options.runtimeVersion ?? safePhp)}`,
    `mkdir -p "${safeDir}"`,
    ...(item.requiresDb && safeDb
      ? [
          `mysql -u root -e "CREATE DATABASE IF NOT EXISTS \`${safeDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"`,
        ]
      : []),
    cmd,
    `echo "Installed ${sanitizeConfigLine(item.name)} at https://${safeDomain}"`,
  ].join('\n');
}

export function generateDnsmasqConfig(state: StackState): string {
  const dns = state.services.find((s) => s.id === 'dns');
  const d = state.dnsSettings;
  const safeTld = sanitizeConfigLine(d.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  const activeRecords = state.dnsRecords.filter((r) => r.enabled);

  const recordLines = activeRecords.map((r: DnsRecord) => {
    const safeHost = sanitizeConfigLine(r.host);
    const safeValue = sanitizeConfigLine(r.value);
    const cleanHost = safeHost.replace(/^\*\./, '');
    if (r.type === 'A' || r.type === 'AAAA') {
      return `address=/${cleanHost}/${safeValue}`;
    }
    if (r.type === 'CNAME') {
      return `cname=${safeHost},${safeValue}`;
    }
    if (r.type === 'MX') {
      const [prio, target] = safeValue.split(/\s+/);
      return `mx-host=${safeHost},${target ?? ''},${prio ?? '10'}`;
    }
    return `txt-record=${safeHost},"${safeValue.replace(/"/g, '')}"`;
  });

  return [
    `# ${APP_NAME} ${APP_VERSION} dnsmasq.conf — Local DNS ${sanitizeConfigLine(dns?.version ?? '2.90')}`,
    `port=${dns?.port ?? 5354}`,
    `listen-address=${sanitizeConfigLine(d.listenAddress)}`,
    'bind-interfaces',
    `cache-size=${Number(d.cacheSize) || 1000}`,
    'no-resolv',
    ...d.upstreamServers.map((s) => `server=${sanitizeConfigLine(s)}`),
    ...(d.wildcardEnabled ? [`address=/.${safeTld}/127.0.0.1`] : []),
    '',
    '# Managed Zone Records',
    ...recordLines,
  ].join('\n');
}

export function generateResolverFile(state: StackState): string {
  const dns = state.services.find((s) => s.id === 'dns');
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  return [
    `# Install to /etc/resolver/${safeTld}`,
    `nameserver ${sanitizeConfigLine(state.dnsSettings.listenAddress)}`,
    `port ${dns?.port ?? 5354}`,
  ].join('\n');
}

export function generateOpenSslSanConfig(
  cert: SslCertificate,
  rootCa?: RootCaConfig
): string {
  const safeCn = sanitizeConfigLine(cert.commonName);
  const safeCountry = sanitizeConfigLine(rootCa?.country ?? 'ID') || 'ID';
  const safeOrg = sanitizeConfigLine(rootCa?.organization ?? `${APP_NAME} Local`);
  const altNames = cert.sans
    .map((san, idx) => `DNS.${idx + 1} = ${sanitizeConfigLine(san)}`)
    .join('\n');
  return [
    '[req]',
    'default_bits = 2048',
    'prompt = no',
    'default_md = sha256',
    'req_extensions = req_ext',
    'distinguished_name = dn',
    '',
    '[dn]',
    `C = ${safeCountry}`,
    `O = ${safeOrg}`,
    `CN = ${safeCn}`,
    '',
    '[req_ext]',
    'subjectAltName = @alt_names',
    'subjectKeyIdentifier = hash',
    'authorityKeyIdentifier = keyid,issuer',
    'basicConstraints = CA:FALSE',
    'keyUsage = digitalSignature, keyEncipherment',
    'extendedKeyUsage = serverAuth',
    '',
    '[alt_names]',
    altNames,
  ].join('\n');
}

export function generateSslScript(state: StackState): string {
  const caPath = sanitizeShellValue(state.rootCa.certPath);
  const sslDir = sanitizeShellValue(
    state.services.find((s) => s.id === 'ssl')?.dataPath ?? './ssl'
  );
  const certs = state.certificates.filter((c) => c.status !== 'revoked');

  const lines = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# ${APP_NAME} ${APP_VERSION} macOS-compatible SSL generator (Apple HT211025: ${MACOS_MAX_LEAF_CERT_DAYS}-day leaf validity)`,
    'if command -v brew >/dev/null 2>&1 && [[ -x "$(brew --prefix openssl@3 2>/dev/null)/bin/openssl" ]]; then',
    '  OPENSSL_BIN="$(brew --prefix openssl@3)/bin/openssl"',
    'else',
    '  OPENSSL_BIN="$(command -v openssl)"',
    'fi',
    `SSL_DIR="${sslDir}"`,
    `CA_CERT="${caPath}"`,
    'CA_KEY="${SSL_DIR}/rootCA-key.pem"',
    'mkdir -p "${SSL_DIR}"',
    'chmod 700 "${SSL_DIR}"',
    '',
    'if [[ ! -f "${CA_CERT}" ]]; then',
    '  "${OPENSSL_BIN}" genrsa -out "${CA_KEY}" 4096',
    '  chmod 600 "${CA_KEY}"',
    `  "\${OPENSSL_BIN}" req -x509 -new -nodes -key "\${CA_KEY}" -sha256 -days ${state.rootCa.validityYears * 365} -subj "/C=${sanitizeShellValue(state.rootCa.country)}/O=${sanitizeShellValue(state.rootCa.organization)}/CN=${sanitizeShellValue(state.rootCa.commonName)}" -out "\${CA_CERT}"`,
    '  sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${CA_CERT}"',
    'fi',
    '',
    ...certs.map((c) => {
      const base = sanitizeFilenameSegment(c.commonName);
      const keyGen =
        c.algorithm === 'ECDSA-P256'
          ? `"\${OPENSSL_BIN}" ecparam -name prime256v1 -genkey -noout -out "\${SSL_DIR}/${base}-key.pem"`
          : `"\${OPENSSL_BIN}" genrsa -out "\${SSL_DIR}/${base}-key.pem" ${c.algorithm === 'RSA-4096' ? '4096' : '2048'}`;
      return [
        `# Certificate: ${sanitizeConfigLine(c.commonName)} (${c.algorithm}, ${MACOS_MAX_LEAF_CERT_DAYS} days max for macOS 12+)`,
        keyGen,
        `chmod 600 "\${SSL_DIR}/${base}-key.pem"`,
        `"\${OPENSSL_BIN}" req -new -key "\${SSL_DIR}/${base}-key.pem" -config "configs/ssl/${base}.cnf" -out "\${SSL_DIR}/${base}.csr"`,
        `"\${OPENSSL_BIN}" x509 -req -in "\${SSL_DIR}/${base}.csr" -CA "\${CA_CERT}" -CAkey "\${CA_KEY}" -CAcreateserial -out "\${SSL_DIR}/${base}.pem" -days ${MACOS_MAX_LEAF_CERT_DAYS} -sha256 -extensions req_ext -extfile "configs/ssl/${base}.cnf"`,
        `rm -f "\${SSL_DIR}/${base}.csr"`,
        '',
      ].join('\n');
    }),
  ];

  return lines.join('\n');
}

export function generateUniversalDmgScript(config: DmgBuildConfig): string {
  const safeName = sanitizeFilenameSegment(config.appName.replace(/\s+/g, ''));
  const safeVolume = sanitizeShellValue(config.volumeName);
  const safeVersion = sanitizeFilenameSegment(config.version);
  const safeBuild = sanitizeShellValue(config.buildNumber);
  const safeBundleId = sanitizeShellValue(config.bundleId);
  const dmgFilename = `${safeName}-${safeVersion}-macOS${config.minMacOS}+-${config.architectures}.dmg`;
  const archFlags =
    config.architectures === 'universal'
      ? '--arch arm64 --arch x86_64'
      : `--arch ${config.architectures}`;

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `APP_NAME="${safeName}"`,
    `BUNDLE_ID="${safeBundleId}"`,
    `VERSION="${safeVersion}"`,
    `MIN_MACOS="${config.minMacOS}"`,
    `ARCH_TARGET="${config.architectures}"`,
    `VOLUME_NAME="${safeVolume}"`,
    `DMG_OUT="dist/${dmgFilename}"`,
    'STAGING_DIR="build/dmg-staging"',
    'APP_BUNDLE="build/${APP_NAME}.app"',
    '',
    'export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"',
    'rm -rf build dist && mkdir -p build dist "${STAGING_DIR}"',
    '',
    'echo "Building SwiftUI shell (${ARCH_TARGET}) for macOS ${MIN_MACOS}+..."',
    `swift build -c release ${archFlags} -Xcc -mmacosx-version-min=${config.minMacOS}`,
    '',
    `BIN_PATH="$(swift build -c release --show-bin-path ${archFlags})/\${APP_NAME}"`,
    'mkdir -p "${APP_BUNDLE}/Contents/MacOS" "${APP_BUNDLE}/Contents/Resources/configs"',
    'cp "${BIN_PATH}" "${APP_BUNDLE}/Contents/MacOS/${APP_NAME}"',
    'cp -R configs/* "${APP_BUNDLE}/Contents/Resources/configs/"',
    'cp -R scripts "${APP_BUNDLE}/Contents/Resources/scripts"',
    'cp -R launchd "${APP_BUNDLE}/Contents/Resources/launchd"',
    ...(config.bundleModularPkgs
      ? [
          '',
          '# Stage pre-built modular .pkg payloads (Apache, Nginx, PHP 8.1-8.6, MySQL, Node.js)',
          'if [[ -d "packages" ]] && compgen -G "packages/*.pkg" > /dev/null; then',
          '  echo "Embedding pre-built modular .pkg installers into DMG..."',
          '  mkdir -p "${APP_BUNDLE}/Contents/Resources/packages" "${STAGING_DIR}/Packages"',
          '  cp packages/*.pkg "${APP_BUNDLE}/Contents/Resources/packages/"',
          '  cp packages/*.pkg "${STAGING_DIR}/Packages/"',
          '  if [[ -f "packages/MANIFEST.sha256" ]]; then',
          '    cp packages/MANIFEST.sha256 "${APP_BUNDLE}/Contents/Resources/packages/"',
          '    cp packages/MANIFEST.sha256 "${STAGING_DIR}/Packages/"',
          '  fi',
          'else',
          '  echo "Note: No pre-built .pkg files found in ./packages — building shell DMG without embedded PKGs."',
          'fi',
        ]
      : ['# Modular PKG bundling disabled.']),
    '',
    'if [[ "${ARCH_TARGET}" == "universal" ]]; then',
    '  lipo -info "${APP_BUNDLE}/Contents/MacOS/${APP_NAME}"',
    'fi',
    '',
    'cat > "${APP_BUNDLE}/Contents/Info.plist" <<EOF',
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    '  <key>CFBundleExecutable</key><string>${APP_NAME}</string>',
    '  <key>CFBundleIdentifier</key><string>${BUNDLE_ID}</string>',
    '  <key>CFBundleName</key><string>${APP_NAME}</string>',
    '  <key>CFBundleShortVersionString</key><string>${VERSION}</string>',
    `  <key>CFBundleVersion</key><string>${safeBuild}</string>`,
    '  <key>LSMinimumSystemVersion</key><string>${MIN_MACOS}</string>',
    '  <key>LSUIElement</key><true/>',
    '</dict></plist>',
    'EOF',
    '',
    config.signingIdentity.trim()
      ? `codesign --deep --force --options runtime --timestamp --sign "${sanitizeShellValue(config.signingIdentity)}" "\${APP_BUNDLE}"`
      : 'codesign --deep --force --sign - "${APP_BUNDLE}"',
    '',
    'cp -R "${APP_BUNDLE}" "${STAGING_DIR}/"',
    'ln -sfn /Applications "${STAGING_DIR}/Applications"',
    '',
    `hdiutil create -volname "\${VOLUME_NAME}" -srcfolder "\${STAGING_DIR}" -ov -format ${config.compression} "\${DMG_OUT}"`,
    '',
    ...(config.notarize
      ? [
          'xcrun notarytool submit "${DMG_OUT}" --keychain-profile "AC_PASSWORD" --wait',
          'xcrun stapler staple "${DMG_OUT}"',
        ]
      : ['# Notarization disabled. Enable when shipping with an Apple Developer ID.']),
    '',
    'shasum -a 256 "${DMG_OUT}" > "${DMG_OUT}.sha256"',
    'echo "Universal DMG ready: ${DMG_OUT}"',
  ].join('\n');
}

export function generatePackageSwift(config: DmgBuildConfig): string {
  const safeName = sanitizeFilenameSegment(config.appName.replace(/\s+/g, ''));
  const macVersion =
    config.minMacOS === '14.0'
      ? '.v14'
      : config.minMacOS === '13.0'
        ? '.v13'
        : '.v12';

  return [
    '// swift-tools-version: 5.9',
    'import PackageDescription',
    '',
    'let package = Package(',
    `    name: "${safeName}",`,
    '    platforms: [',
    `        .macOS(${macVersion})`,
    '    ],',
    '    products: [',
    `        .executable(name: "${safeName}", targets: ["${safeName}"])`,
    '    ],',
    '    targets: [',
    `        .executableTarget(name: "${safeName}", path: "Sources")`,
    '    ]',
    ')',
  ].join('\n');
}

export function generateSwiftAppShell(state: StackState): string {
  const safeName = sanitizeFilenameSegment(state.dmgConfig.appName.replace(/\s+/g, ''));
  const activeServices = state.services
    .filter((s) => s.id !== 'ssl')
    .map(
      (s) =>
        `        StackItem(name: "${sanitizeQuotedValue(s.name)}", version: "${sanitizeQuotedValue(s.version)}", port: ${s.port})`
    )
    .join(',\n');

  return [
    'import SwiftUI',
    '',
    'struct StackItem: Identifiable {',
    '    let id = UUID()',
    '    let name: String',
    '    let version: String',
    '    let port: Int',
    '}',
    '',
    '@main',
    `struct ${safeName}App: App {`,
    '    private let items: [StackItem] = [',
    activeServices,
    '    ]',
    '',
    '    var body: some Scene {',
    '        WindowGroup {',
    '            VStack(alignment: .leading, spacing: 12) {',
    `                Text("${safeName} ${APP_VERSION} — macOS ${state.dmgConfig.minMacOS}+ Universal")`,
    '                    .font(.headline)',
    '                List(items) { item in',
    '                    HStack {',
    '                        Text(item.name)',
    '                        Text(item.version)',
    '                            .foregroundColor(.secondary)',
    '                        Spacer()',
    '                        Text("Port \\(item.port)")',
    '                            .monospacedDigit()',
    '                            .foregroundColor(.secondary)',
    '                    }',
    '                }',
    '                Button("Run Stack Installer") {',
    '                    let script = Bundle.main.resourceURL?.appendingPathComponent("scripts/install-stack.sh")',
    '                    if let path = script?.path {',
    '                        let proc = Process()',
    '                        proc.executableURL = URL(fileURLWithPath: "/usr/bin/env")',
    '                        proc.arguments = ["bash", path]',
    '                        try? proc.run()',
    '                    }',
    '                }',
    '            }',
    '            .padding(20)',
    '            .frame(minWidth: 460, minHeight: 380)',
    '        }',
    '    }',
    '}',
  ].join('\n');
}

export function generateVerifyStagePkgsScript(): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '# Verifies SHA-256 checksums and stages pre-built modular .pkg files into ./packages',
    'RAW_DIR="${1:-raw-pkgs}"',
    'OUT_DIR="${2:-packages}"',
    'mkdir -p "${OUT_DIR}"',
    'rm -f "${OUT_DIR}/MANIFEST.sha256"',
    '',
    'if [[ ! -d "${RAW_DIR}" ]]; then',
    '  echo "No modular .pkg directory found at ${RAW_DIR}."',
    '  exit 0',
    'fi',
    '',
    'found=0',
    'while IFS= read -r -d "" pkg; do',
    '  found=$((found + 1))',
    '  base="$(basename "${pkg}")"',
    '  dir="$(dirname "${pkg}")"',
    '  if [[ -f "${dir}/${base}.sha256" ]]; then',
    '    (cd "${dir}" && shasum -a 256 -c "${base}.sha256")',
    '  else',
    '    echo "Warning: missing checksum file for ${base}; computing SHA-256."',
    '  fi',
    '  cp "${pkg}" "${OUT_DIR}/${base}"',
    '  (cd "${OUT_DIR}" && shasum -a 256 "${base}" >> MANIFEST.sha256)',
    'done < <(find "${RAW_DIR}" -type f -name "*.pkg" -print0 | sort -z)',
    '',
    'if [[ "${found}" -eq 0 ]]; then',
    '  echo "No modular .pkg files found in ${RAW_DIR}."',
    'else',
    '  echo "Staged and verified ${found} modular .pkg installer(s) in ${OUT_DIR}/"',
    '  cat "${OUT_DIR}/MANIFEST.sha256"',
    'fi',
  ].join('\n');
}

function safeRepoSlug(raw: string): string {
  const cleaned = sanitizeConfigLine(raw).trim();
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(cleaned)
    ? cleaned
    : 'sparkstackforge/sparkstackforge';
}

export function generateGitHubWorkflow(config: DmgBuildConfig): string {
  const safeName = sanitizeFilenameSegment(config.appName.replace(/\s+/g, ''));
  const safeVer = sanitizeFilenameSegment(config.version);
  const safeRepo = safeRepoSlug(config.githubRepo);
  return [
    'name: Build macOS Universal DMG (with Modular PKGs)',
    '',
    'on:',
    '  workflow_dispatch:',
    '    inputs:',
    '      include_modular_pkgs:',
    '        description: "Bundle pre-built modular .pkg files inside the DMG"',
    '        type: boolean',
    '        default: true',
    '      pkg_release_tag:',
    '        description: "GitHub Release tag containing modular .pkg assets (leave blank for latest)"',
    '        type: string',
    '        required: false',
    '        default: ""',
    '      build_missing_pkgs:',
    '        description: "Run reusable modular PKG builders before assembling DMG"',
    '        type: boolean',
    '        default: false',
    '  push:',
    '    tags: ["v*"]',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  APP_NAME: "${safeName}"`,
    `  APP_VERSION: "${safeVer}"`,
    `  MIN_MACOS: "${config.minMacOS}"`,
    `  SOURCE_REPO: "${safeRepo}"`,
    '',
    'jobs:',
    '  pkg-apache:',
    '    if: ${{ inputs.build_missing_pkgs == true }}',
    '    uses: ./.github/workflows/build-pkg-apache.yml',
    '    permissions:',
    '      contents: read',
    '',
    '  pkg-nginx:',
    '    if: ${{ inputs.build_missing_pkgs == true }}',
    '    uses: ./.github/workflows/build-pkg-nginx.yml',
    '    permissions:',
    '      contents: read',
    '',
    '  pkg-php:',
    '    if: ${{ inputs.build_missing_pkgs == true }}',
    '    uses: ./.github/workflows/build-pkg-php.yml',
    '    permissions:',
    '      contents: read',
    '',
    '  pkg-mysql:',
    '    if: ${{ inputs.build_missing_pkgs == true }}',
    '    uses: ./.github/workflows/build-pkg-mysql.yml',
    '    permissions:',
    '      contents: read',
    '',
    '  pkg-nodejs:',
    '    if: ${{ inputs.build_missing_pkgs == true }}',
    '    uses: ./.github/workflows/build-pkg-nodejs.yml',
    '    permissions:',
    '      contents: read',
    '',
    '  build-dmg:',
    '    needs: [pkg-apache, pkg-nginx, pkg-php, pkg-mysql, pkg-nodejs]',
    '    if: always() && (needs.pkg-apache.result == \'success\' || needs.pkg-apache.result == \'skipped\') && (needs.pkg-nginx.result == \'success\' || needs.pkg-nginx.result == \'skipped\') && (needs.pkg-php.result == \'success\' || needs.pkg-php.result == \'skipped\') && (needs.pkg-mysql.result == \'success\' || needs.pkg-mysql.result == \'skipped\') && (needs.pkg-nodejs.result == \'success\' || needs.pkg-nodejs.result == \'skipped\')',
    '    runs-on: macos-15',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Verify Xcode & Swift toolchain',
    '        run: xcodebuild -version && swift --version',
    '',
    '      - name: Download modular PKG artifacts from current run (when built)',
    '        if: ${{ inputs.build_missing_pkgs == true }}',
    '        uses: actions/download-artifact@v8',
    '        with:',
    '          pattern: "*-pkg-*"',
    '          path: raw-pkgs',
    '          merge-multiple: false',
    '',
    '      - name: Fetch pre-built modular PKGs from GitHub Releases',
    '        if: ${{ (github.event_name == \'push\' || inputs.include_modular_pkgs == true) && inputs.build_missing_pkgs != true }}',
    '        env:',
    '          GH_TOKEN: ${{ github.token }}',
    '          PKG_RELEASE_TAG: ${{ inputs.pkg_release_tag }}',
    '        run: |',
    '          set -euo pipefail',
    '          mkdir -p raw-pkgs',
    '          if [[ -n "${PKG_RELEASE_TAG}" ]]; then',
    '            gh release download "${PKG_RELEASE_TAG}" --repo "${SOURCE_REPO}" --pattern "*.pkg*" --dir raw-pkgs --clobber || echo "No matching .pkg assets on tag ${PKG_RELEASE_TAG}"',
    '          else',
    '            gh release download --repo "${SOURCE_REPO}" --pattern "*.pkg*" --dir raw-pkgs --clobber || echo "No pre-built .pkg release assets published yet"',
    '          fi',
    '',
    '      - name: Verify checksums & stage modular PKGs',
    '        if: ${{ github.event_name == \'push\' || inputs.include_modular_pkgs == true }}',
    '        run: |',
    '          chmod +x scripts/verify-and-stage-pkgs.sh',
    '          ./scripts/verify-and-stage-pkgs.sh raw-pkgs packages',
    '',
    '      - name: Build Universal DMG (arm64 + x86_64)',
    '        run: chmod +x build-universal-dmg.sh && ./build-universal-dmg.sh',
    '',
    '      - name: Upload DMG & checksum artifacts',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    `          name: ${safeName}-${safeVer}-macOS${config.minMacOS}+-${config.architectures}`,
    '          path: |',
    '            dist/*.dmg*',
    '            packages/MANIFEST.sha256',
    '          if-no-files-found: warn',
    '',
    '  publish-release:',
    '    needs: [build-dmg]',
    '    if: startsWith(github.ref, \'refs/tags/v\')',
    '    runs-on: ubuntu-latest',
    '    permissions:',
    '      contents: write',
    '    steps:',
    '      - name: Download DMG artifact',
    '        uses: actions/download-artifact@v8',
    '        with:',
    `          name: ${safeName}-${safeVer}-macOS${config.minMacOS}+-${config.architectures}`,
    '          path: release-assets',
    '      - name: Attach DMG to GitHub Release',
    '        uses: softprops/action-gh-release@v3',
    '        with:',
    '          files: release-assets/*',
    '          generate_release_notes: true',
  ].join('\n');
}

export function generateApachePkgWorkflow(config: DmgBuildConfig): string {
  const safeId = sanitizeConfigLine(config.bundleId).replace(/[^a-zA-Z0-9.-]/g, '') || 'com.sparkstackforge.macos';
  return [
    'name: Build Modular Apache PKG',
    '',
    'on:',
    '  workflow_call:',
    '  workflow_dispatch:',
    '    inputs:',
    '      apache_version:',
    '        description: "Apache HTTP Server version"',
    '        type: choice',
    '        options: ["2.4.72", "2.4.66"]',
    '        default: "2.4.72"',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  MIN_MACOS: "${config.minMacOS}"`,
    `  PKG_PREFIX_BASE: "/opt/sparkstackforge"`,
    '',
    'jobs:',
    '  build-apache:',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        include:',
    '          - os: macos-15',
    '            arch: arm64',
    '          - os: macos-15-intel',
    '            arch: x86_64',
    '    runs-on: ${{ matrix.os }}',
    '    steps:',
    '      - name: Install build dependencies',
    '        run: brew install apr apr-util pcre2 openssl@3 nghttp2 curl',
    '',
    '      - name: Download, verify & compile Apache HTTP Server',
    '        env:',
    '          APACHE_VERSION: ${{ inputs.apache_version || \'2.4.72\' }}',
    '          TARGET_ARCH: ${{ matrix.arch }}',
    '        run: |',
    '          set -euo pipefail',
    '          export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"',
    '          PREFIX="${PKG_PREFIX_BASE}/apache-${APACHE_VERSION}"',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '',
    '          URL="https://www.apache.org/dist/httpd/httpd-${APACHE_VERSION}.tar.gz"',
    '          curl -fsSL -o "${WORKDIR}/httpd.tar.gz" "${URL}"',
    '          curl -fsSL -o "${WORKDIR}/httpd.tar.gz.sha256" "${URL}.sha256"',
    '          EXPECTED="$(awk \'{print $1}\' "${WORKDIR}/httpd.tar.gz.sha256")"',
    '          echo "${EXPECTED}  ${WORKDIR}/httpd.tar.gz" | shasum -a 256 -c -',
    '',
    '          tar -xzf "${WORKDIR}/httpd.tar.gz" -C "${WORKDIR}"',
    '          cd "${WORKDIR}/httpd-${APACHE_VERSION}"',
    '          ./configure \\',
    '            --prefix="${PREFIX}" \\',
    '            --enable-so --enable-ssl --enable-http2 --enable-rewrite --enable-proxy --enable-proxy-fcgi --enable-headers --enable-deflate \\',
    '            --with-apr="$(brew --prefix apr)" \\',
    '            --with-apr-util="$(brew --prefix apr-util)" \\',
    '            --with-pcre="$(brew --prefix pcre2)" \\',
    '            --with-ssl="$(brew --prefix openssl@3)" \\',
    '            --with-nghttp2="$(brew --prefix nghttp2)"',
    '          make -j"$(sysctl -n hw.ncpu)"',
    '          mkdir -p "${WORKDIR}/pkgroot"',
    '          make install DESTDIR="${WORKDIR}/pkgroot"',
    '',
    '          mkdir -p "${GITHUB_WORKSPACE}/out"',
    '          PKG_FILE="${GITHUB_WORKSPACE}/out/sparkstackforge-apache-${APACHE_VERSION}-macOS${MIN_MACOS}+-${TARGET_ARCH}.pkg"',
    '          pkgbuild \\',
    '            --root "${WORKDIR}/pkgroot" \\',
    `            --identifier "${safeId}.pkg.apache.\${APACHE_VERSION}" \\`,
    '            --version "${APACHE_VERSION}" \\',
    '            --install-location "/" \\',
    '            "${PKG_FILE}"',
    '          (cd "${GITHUB_WORKSPACE}/out" && shasum -a 256 "$(basename "${PKG_FILE}")" > "$(basename "${PKG_FILE}").sha256")',
    '',
    '      - name: Upload Apache PKG artifact',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    '          name: apache-pkg-${{ matrix.arch }}',
    '          path: out/*.pkg*',
  ].join('\n');
}

export function generateNginxPkgWorkflow(config: DmgBuildConfig): string {
  const safeId = sanitizeConfigLine(config.bundleId).replace(/[^a-zA-Z0-9.-]/g, '') || 'com.sparkstackforge.macos';
  return [
    'name: Build Modular Nginx PKG',
    '',
    'on:',
    '  workflow_call:',
    '  workflow_dispatch:',
    '    inputs:',
    '      nginx_version:',
    '        description: "Nginx version (1.30.9 stable default)"',
    '        type: choice',
    '        options: ["1.30.9", "1.31.11", "1.28.4"]',
    '        default: "1.30.9"',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  MIN_MACOS: "${config.minMacOS}"`,
    '  PKG_PREFIX_BASE: "/opt/sparkstackforge"',
    '',
    'jobs:',
    '  build-nginx:',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        include:',
    '          - os: macos-15',
    '            arch: arm64',
    '          - os: macos-15-intel',
    '            arch: x86_64',
    '    runs-on: ${{ matrix.os }}',
    '    steps:',
    '      - name: Install build dependencies',
    '        run: brew install pcre2 openssl@3 zlib curl',
    '',
    '      - name: Download & compile Nginx',
    '        env:',
    '          NGINX_VERSION: ${{ inputs.nginx_version || \'1.30.9\' }}',
    '          TARGET_ARCH: ${{ matrix.arch }}',
    '        run: |',
    '          set -euo pipefail',
    '          export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"',
    '          PREFIX="${PKG_PREFIX_BASE}/nginx-${NGINX_VERSION}"',
    '          OPENSSL_PREFIX="$(brew --prefix openssl@3)"',
    '          PCRE2_PREFIX="$(brew --prefix pcre2)"',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '',
    '          curl -fsSL -o "${WORKDIR}/nginx.tar.gz" "https://nginx.org/download/nginx-${NGINX_VERSION}.tar.gz"',
    '          tar -xzf "${WORKDIR}/nginx.tar.gz" -C "${WORKDIR}"',
    '          cd "${WORKDIR}/nginx-${NGINX_VERSION}"',
    '          ./configure \\',
    '            --prefix="${PREFIX}" \\',
    '            --conf-path="${PKG_PREFIX_BASE}/etc/nginx/nginx.conf" \\',
    '            --with-http_ssl_module --with-http_v2_module --with-http_gzip_static_module --with-http_stub_status_module \\',
    '            --with-cc-opt="-I${OPENSSL_PREFIX}/include -I${PCRE2_PREFIX}/include" \\',
    '            --with-ld-opt="-L${OPENSSL_PREFIX}/lib -L${PCRE2_PREFIX}/lib"',
    '          make -j"$(sysctl -n hw.ncpu)"',
    '          mkdir -p "${WORKDIR}/pkgroot"',
    '          make install DESTDIR="${WORKDIR}/pkgroot"',
    '',
    '          mkdir -p "${GITHUB_WORKSPACE}/out"',
    '          PKG_FILE="${GITHUB_WORKSPACE}/out/sparkstackforge-nginx-${NGINX_VERSION}-macOS${MIN_MACOS}+-${TARGET_ARCH}.pkg"',
    '          pkgbuild \\',
    '            --root "${WORKDIR}/pkgroot" \\',
    `            --identifier "${safeId}.pkg.nginx.\${NGINX_VERSION}" \\`,
    '            --version "${NGINX_VERSION}" \\',
    '            --install-location "/" \\',
    '            "${PKG_FILE}"',
    '          (cd "${GITHUB_WORKSPACE}/out" && shasum -a 256 "$(basename "${PKG_FILE}")" > "$(basename "${PKG_FILE}").sha256")',
    '',
    '      - name: Upload Nginx PKG artifact',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    '          name: nginx-pkg-${{ matrix.arch }}',
    '          path: out/*.pkg*',
  ].join('\n');
}

export function generatePhpPkgWorkflow(config: DmgBuildConfig): string {
  const safeId = sanitizeConfigLine(config.bundleId).replace(/[^a-zA-Z0-9.-]/g, '') || 'com.sparkstackforge.macos';
  return [
    'name: Build Modular PHP 8.1-8.6 PKGs',
    '',
    'on:',
    '  workflow_call:',
    '    inputs:',
    '      php_branch:',
    '        description: "PHP branch to build (all builds 8.1 through 8.6)"',
    '        type: string',
    '        required: false',
    '        default: "all"',
    '  workflow_dispatch:',
    '    inputs:',
    '      php_branch:',
    '        description: "PHP branch to build (all builds 8.1 through 8.6)"',
    '        type: choice',
    '        options: ["all", "8.6", "8.5", "8.4", "8.3", "8.2", "8.1"]',
    '        default: "all"',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  MIN_MACOS: "${config.minMacOS}"`,
    '  PKG_PREFIX_BASE: "/opt/sparkstackforge"',
    '',
    'jobs:',
    '  prepare:',
    '    runs-on: ubuntu-latest',
    '    outputs:',
    '      php_matrix: ${{ steps.filter.outputs.matrix }}',
    '    steps:',
    '      - name: Select PHP branches for matrix',
    '        id: filter',
    '        env:',
    '          PHP_BRANCH: ${{ inputs.php_branch || \'all\' }}',
    '        run: |',
    '          python3 - <<\'PY\'',
    '          import json, os',
    '          all_items = [',
    '            {"branch": "8.6", "version": "8.6.1"},',
    '            {"branch": "8.5", "version": "8.5.14"},',
    '            {"branch": "8.4", "version": "8.4.29"},',
    '            {"branch": "8.3", "version": "8.3.38"},',
    '            {"branch": "8.2", "version": "8.2.37"},',
    '            {"branch": "8.1", "version": "8.1.34"},',
    '          ]',
    '          want = os.environ.get("PHP_BRANCH", "all").strip() or "all"',
    '          selected = all_items if want == "all" else [x for x in all_items if x["branch"] == want]',
    '          if not selected:',
    '              raise SystemExit(f"Unsupported php_branch: {want}")',
    '          with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:',
    '              fh.write(f"matrix={json.dumps(selected)}\\n")',
    '          PY',
    '',
    '  build-php:',
    '    needs: [prepare]',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        php: ${{ fromJSON(needs.prepare.outputs.php_matrix) }}',
    '        runner:',
    '          - { os: "macos-15", arch: "arm64" }',
    '          - { os: "macos-15-intel", arch: "x86_64" }',
    '    runs-on: ${{ matrix.runner.os }}',
    '    steps:',
    '      - name: Install build dependencies',
    '        run: brew install autoconf automake bison pkg-config re2c openssl@3 icu4c libzip oniguruma curl libxml2 sqlite',
    '',
    '      - name: Download & compile PHP-FPM + CLI',
    '        env:',
    '          PHP_BRANCH: ${{ matrix.php.branch }}',
    '          PHP_VERSION: ${{ matrix.php.version }}',
    '          TARGET_ARCH: ${{ matrix.runner.arch }}',
    '        run: |',
    '          set -euo pipefail',
    '          export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"',
    '          PREFIX="${PKG_PREFIX_BASE}/php/${PHP_BRANCH}"',
    '          export PKG_CONFIG_PATH="$(brew --prefix openssl@3)/lib/pkgconfig:$(brew --prefix icu4c)/lib/pkgconfig:$(brew --prefix libzip)/lib/pkgconfig:$(brew --prefix curl)/lib/pkgconfig:$(brew --prefix oniguruma)/lib/pkgconfig:$(brew --prefix libxml2)/lib/pkgconfig:${PKG_CONFIG_PATH:-}"',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '',
    '          curl -fsSL -o "${WORKDIR}/php.tar.gz" "https://www.php.net/distributions/php-${PHP_VERSION}.tar.gz"',
    '          tar -xzf "${WORKDIR}/php.tar.gz" -C "${WORKDIR}"',
    '          cd "${WORKDIR}/php-${PHP_VERSION}"',
    '          ./configure \\',
    '            --prefix="${PREFIX}" \\',
    '            --with-config-file-path="${PKG_PREFIX_BASE}/etc/php/${PHP_BRANCH}" \\',
    '            --enable-fpm --with-fpm-user=nobody --with-fpm-group=staff \\',
    '            --enable-mbstring --enable-intl --enable-bcmath --enable-opcache --enable-soap \\',
    '            --with-openssl --with-curl --with-zip --with-zlib --with-mysqli --with-pdo-mysql=mysqlnd',
    '          make -j"$(sysctl -n hw.ncpu)"',
    '          mkdir -p "${WORKDIR}/pkgroot"',
    '          make install INSTALL_ROOT="${WORKDIR}/pkgroot"',
    '',
    '          mkdir -p "${GITHUB_WORKSPACE}/out"',
    '          PKG_FILE="${GITHUB_WORKSPACE}/out/sparkstackforge-php-${PHP_VERSION}-macOS${MIN_MACOS}+-${TARGET_ARCH}.pkg"',
    '          pkgbuild \\',
    '            --root "${WORKDIR}/pkgroot" \\',
    `            --identifier "${safeId}.pkg.php.\${PHP_BRANCH}" \\`,
    '            --version "${PHP_VERSION}" \\',
    '            --install-location "/" \\',
    '            "${PKG_FILE}"',
    '          (cd "${GITHUB_WORKSPACE}/out" && shasum -a 256 "$(basename "${PKG_FILE}")" > "$(basename "${PKG_FILE}").sha256")',
    '',
    '      - name: Upload PHP PKG artifact',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    '          name: php-${{ matrix.php.branch }}-pkg-${{ matrix.runner.arch }}',
    '          path: out/*.pkg*',
  ].join('\n');
}

export function generateMysqlPkgWorkflow(config: DmgBuildConfig): string {
  const safeId = sanitizeConfigLine(config.bundleId).replace(/[^a-zA-Z0-9.-]/g, '') || 'com.sparkstackforge.macos';
  return [
    'name: Build Modular MySQL 5.7-9.7 PKGs',
    '',
    'on:',
    '  workflow_call:',
    '    inputs:',
    '      mysql_formula:',
    '        description: "MySQL version line (9.7 LTS default, 8.4 LTS, 8.0 EOL, or 5.7.44 EOL legacy note)"',
    '        type: string',
    '        required: false',
    '        default: "mysql@9.7"',
    '  workflow_dispatch:',
    '    inputs:',
    '      mysql_formula:',
    '        description: "MySQL version line (9.7 LTS default, 8.4 LTS, 8.0 EOL)"',
    '        type: choice',
    '        options: ["mysql@9.7", "mysql@8.4", "mysql@8.0"]',
    '        default: "mysql@9.7"',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  MIN_MACOS: "${config.minMacOS}"`,
    '  PKG_PREFIX_BASE: "/opt/sparkstackforge"',
    '',
    'jobs:',
    '  build-mysql:',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        include:',
    '          - os: macos-15',
    '            arch: arm64',
    '          - os: macos-15-intel',
    '            arch: x86_64',
    '    runs-on: ${{ matrix.os }}',
    '    steps:',
    '      - name: Install & package MySQL (5.7–9.7) into modular PKG',
    '        env:',
    '          MYSQL_FORMULA: ${{ inputs.mysql_formula || \'mysql@9.7\' }}',
    '          TARGET_ARCH: ${{ matrix.arch }}',
    '        run: |',
    '          set -euo pipefail',
    '          # Note: MySQL 5.7.44 (EOL Oct 2023) is removed from Homebrew core;',
    '          # provide legacy archive tarballs separately if 5.7 compatibility is required.',
    '          brew install "${MYSQL_FORMULA}"',
    '          SRC_PREFIX="$(brew --prefix "${MYSQL_FORMULA}")"',
    '          MYSQL_VER="$(brew list --versions "${MYSQL_FORMULA}" | awk \'{print $2}\' | sed \'s/_.*//\')"',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '',
    '          DEST="${WORKDIR}/pkgroot${PKG_PREFIX_BASE}/mysql-${MYSQL_VER}"',
    '          mkdir -p "${DEST}"',
    '          # Copy binaries & support files without overwriting user datadirs',
    '          rsync -a --exclude="var/" "${SRC_PREFIX}/" "${DEST}/"',
    '',
    '          mkdir -p "${GITHUB_WORKSPACE}/out"',
    '          PKG_FILE="${GITHUB_WORKSPACE}/out/sparkstackforge-mysql-${MYSQL_VER}-macOS${MIN_MACOS}+-${TARGET_ARCH}.pkg"',
    '          pkgbuild \\',
    '            --root "${WORKDIR}/pkgroot" \\',
    `            --identifier "${safeId}.pkg.mysql.\${MYSQL_VER}" \\`,
    '            --version "${MYSQL_VER}" \\',
    '            --install-location "/" \\',
    '            "${PKG_FILE}"',
    '          (cd "${GITHUB_WORKSPACE}/out" && shasum -a 256 "$(basename "${PKG_FILE}")" > "$(basename "${PKG_FILE}").sha256")',
    '',
    '      - name: Upload MySQL PKG artifact',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    '          name: mysql-pkg-${{ matrix.arch }}',
    '          path: out/*.pkg*',
  ].join('\n');
}

export function generateNodePkgWorkflow(config: DmgBuildConfig): string {
  const safeId = sanitizeConfigLine(config.bundleId).replace(/[^a-zA-Z0-9.-]/g, '') || 'com.sparkstackforge.macos';
  return [
    'name: Build Modular Node.js LTS 20-26 PKGs',
    '',
    'on:',
    '  workflow_call:',
    '    inputs:',
    '      node_major:',
    '        description: "Node.js LTS line to package (all builds 26, 24, 22, and 20)"',
    '        type: string',
    '        required: false',
    '        default: "all"',
    '  workflow_dispatch:',
    '    inputs:',
    '      node_major:',
    '        description: "Node.js LTS line to package (all builds 26, 24, 22, and 20)"',
    '        type: choice',
    '        options: ["all", "26", "24", "22", "20"]',
    '        default: "all"',
    '',
    'permissions:',
    '  contents: read',
    '',
    'env:',
    `  MIN_MACOS: "${config.minMacOS}"`,
    '  PKG_PREFIX_BASE: "/opt/sparkstackforge"',
    '',
    'jobs:',
    '  prepare:',
    '    runs-on: ubuntu-latest',
    '    outputs:',
    '      node_matrix: ${{ steps.filter.outputs.matrix }}',
    '    steps:',
    '      - name: Select Node.js LTS lines for matrix',
    '        id: filter',
    '        env:',
    '          NODE_MAJOR: ${{ inputs.node_major || \'all\' }}',
    '        run: |',
    '          python3 - <<\'PY\'',
    '          import json, os',
    '          all_items = [',
    '            {"major": "26", "version": "26.15.1"},',
    '            {"major": "24", "version": "24.24.0"},',
    '            {"major": "22", "version": "22.24.0"},',
    '            {"major": "20", "version": "20.20.2"},',
    '          ]',
    '          want = os.environ.get("NODE_MAJOR", "all").strip() or "all"',
    '          selected = all_items if want == "all" else [x for x in all_items if x["major"] == want]',
    '          if not selected:',
    '              raise SystemExit(f"Unsupported node_major: {want}")',
    '          with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:',
    '              fh.write(f"matrix={json.dumps(selected)}\\n")',
    '          PY',
    '',
    '  build-node:',
    '    needs: [prepare]',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        node: ${{ fromJSON(needs.prepare.outputs.node_matrix) }}',
    '        runner:',
    '          - { os: "macos-15", arch: "arm64", distArch: "arm64" }',
    '          - { os: "macos-15-intel", arch: "x86_64", distArch: "x64" }',
    '    runs-on: ${{ matrix.runner.os }}',
    '    steps:',
    '      - name: Download official Node.js tarball, verify SHASUMS256 & package PKG',
    '        env:',
    '          NODE_MAJOR: ${{ matrix.node.major }}',
    '          NODE_VERSION: ${{ matrix.node.version }}',
    '          TARGET_ARCH: ${{ matrix.runner.arch }}',
    '          DIST_ARCH: ${{ matrix.runner.distArch }}',
    '        run: |',
    '          set -euo pipefail',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '          ARCHIVE="node-v${NODE_VERSION}-darwin-${DIST_ARCH}.tar.gz"',
    '          BASE_URL="https://nodejs.org/dist/v${NODE_VERSION}"',
    '          curl -fsSL -o "${WORKDIR}/${ARCHIVE}" "${BASE_URL}/${ARCHIVE}"',
    '          curl -fsSL -o "${WORKDIR}/SHASUMS256.txt" "${BASE_URL}/SHASUMS256.txt"',
    '          (cd "${WORKDIR}" && grep " ${ARCHIVE}\$" SHASUMS256.txt | shasum -a 256 -c -)',
    '',
    '          DEST="${WORKDIR}/pkgroot${PKG_PREFIX_BASE}/node/${NODE_MAJOR}"',
    '          mkdir -p "${DEST}"',
    '          tar -xzf "${WORKDIR}/${ARCHIVE}" --strip-components=1 -C "${DEST}"',
    '',
    '          mkdir -p "${GITHUB_WORKSPACE}/out"',
    '          PKG_FILE="${GITHUB_WORKSPACE}/out/sparkstackforge-node-${NODE_VERSION}-macOS${MIN_MACOS}+-${TARGET_ARCH}.pkg"',
    '          pkgbuild \\',
    '            --root "${WORKDIR}/pkgroot" \\',
    `            --identifier "${safeId}.pkg.node.\${NODE_MAJOR}" \\`,
    '            --version "${NODE_VERSION}" \\',
    '            --install-location "/" \\',
    '            "${PKG_FILE}"',
    '          (cd "${GITHUB_WORKSPACE}/out" && shasum -a 256 "$(basename "${PKG_FILE}")" > "$(basename "${PKG_FILE}").sha256")',
    '',
    '      - name: Upload Node.js PKG artifact',
    '        uses: actions/upload-artifact@v7',
    '        with:',
    '          name: node-${{ matrix.node.major }}-pkg-${{ matrix.runner.arch }}',
    '          path: out/*.pkg*',
  ].join('\n');
}

export function generateMegaLinterConfig(): string {
  return [
    '# Lightweight MegaLinter v10 configuration (excludes heavy Java/C++/Rust/Go linters)',
    'APPLY_FIXES: none',
    'PARALLEL: true',
    'PRINT_ALPACA: false',
    'SHOW_ELAPSED_TIME: true',
    'DISABLE:',
    '  - JAVA',
    '  - CPP',
    '  - C',
    '  - CSHARP',
    '  - GO',
    '  - RUST',
    '  - RUBY',
    '  - KOTLIN',
    '  - SCALA',
    'ENABLE_LINTERS:',
    '  - ACTION_ACTIONLINT',
    '  - BASH_EXEC',
    '  - BASH_SHELLCHECK',
    '  - JSON_JSONLINT',
    '  - MARKDOWN_MARKDOWNLINT',
    '  - REPOSITORY_GITLEAKS',
    '  - YAML_YAMLLINT',
    'FILTER_REGEX_EXCLUDE: "(node_modules/|dist/|\\.playwright-cli/)"',
    'BASH_SHELLCHECK_ARGUMENTS: "--severity=warning"',
    'FAIL_ON_MISSING_CONFIG: false',
  ].join('\n');
}

export function generateCiLintWorkflow(): string {
  return [
    'name: CI Lint, Typecheck & Build',
    '',
    'on:',
    '  push:',
    '    branches: ["main", "master"]',
    '  pull_request:',
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  typecheck-test-build:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 10',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Setup Node.js LTS',
    '        uses: actions/setup-node@v7',
    '        with:',
    '          node-version: "24"',
    '          cache: "npm"',
    '',
    '      - name: Install dependencies',
    '        run: npm ci',
    '',
    '      - name: TypeScript check',
    '        run: npm run lint',
    '',
    '      - name: Unit tests',
    '        run: npx tsx --test src/utils/stackGenerators.test.ts',
    '',
    '      - name: Production build',
    '        run: npm run build',
    '',
    '  actionlint:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 5',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Install verified actionlint v1.7.12 & check workflows',
    '        env:',
    '          ACTIONLINT_VERSION: "1.7.12"',
    '        run: |',
    '          set -euo pipefail',
    '          WORKDIR="$(mktemp -d)"',
    '          trap \'rm -rf "${WORKDIR}"\' EXIT',
    '          TAR="actionlint_${ACTIONLINT_VERSION}_linux_amd64.tar.gz"',
    '          BASE="https://github.com/rhysd/actionlint/releases/download/v${ACTIONLINT_VERSION}"',
    '          curl -fsSL -o "${WORKDIR}/${TAR}" "${BASE}/${TAR}"',
    '          curl -fsSL -o "${WORKDIR}/checksums.txt" "${BASE}/actionlint_${ACTIONLINT_VERSION}_checksums.txt"',
    '          (cd "${WORKDIR}" && grep " ${TAR}$" checksums.txt | sha256sum -c -)',
    '          tar -xzf "${WORKDIR}/${TAR}" -C "${WORKDIR}" actionlint',
    '          "${WORKDIR}/actionlint" -color .github/workflows/*.yml',
    '',
    '  megalinter:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 10',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          fetch-depth: 0',
    '          persist-credentials: false',
    '',
    '      - name: Run MegaLinter v10 (ci_light flavor)',
    '        uses: oxsecurity/megalinter@v10',
    '        with:',
    '          image: ghcr.io/oxsecurity/megalinter-ci_light:v10',
    '        env:',
    '          VALIDATE_ALL_CODEBASE: ${{ github.event_name == \'push\' || github.event_name == \'workflow_dispatch\' }}',
    '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
  ].join('\n');
}

export function generateCiSecurityWorkflow(): string {
  return [
    'name: CI Security & Workflow Audit',
    '',
    'on:',
    '  push:',
    '    branches: ["main", "master"]',
    '  pull_request:',
    '  schedule:',
    '    - cron: "0 3 * * 1"',
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  zizmor:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 5',
    '    permissions:',
    '      contents: read',
    '      actions: read',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Audit GitHub Actions workflows with zizmor',
    '        uses: zizmorcore/zizmor-action@v0.9.0',
    '        with:',
    '          advanced-security: "false"',
    '          annotations: "true"',
    '',
    '  gitleaks:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 5',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          fetch-depth: 0',
    '          persist-credentials: false',
    '',
    '      - name: Secret scan with Gitleaks v3',
    '        uses: gitleaks/gitleaks-action@v3',
    '        env:',
    '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
    '',
    '  codeql:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 10',
    '    permissions:',
    '      actions: read',
    '      contents: read',
    '      security-events: write',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    '        language: ["javascript-typescript", "actions"]',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Initialize CodeQL v4',
    '        uses: github/codeql-action/init@v4',
    '        with:',
    '          languages: ${{ matrix.language }}',
    '',
    '      - name: Perform CodeQL Analysis',
    '        uses: github/codeql-action/analyze@v4',
    '',
    '  dependency-review:',
    '    if: github.event_name == \'pull_request\'',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 5',
    '    permissions:',
    '      contents: read',
    '      pull-requests: write',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v7',
    '        with:',
    '          persist-credentials: false',
    '',
    '      - name: Dependency Review v5',
    '        uses: actions/dependency-review-action@v5',
  ].join('\n');
}

function resolveLaunchdBinary(id: 'nginx' | 'mysql', source: string, version: string): string {
  const cleanVer = version.split(' ')[0];
  if (id === 'nginx') {
    if (source === 'brew') return '/opt/homebrew/opt/nginx/bin/nginx';
    if (source === 'github-pkg') return `/opt/sparkstackforge/nginx-${cleanVer}/sbin/nginx`;
    return `/Applications/${APP_NAME}.app/Contents/Resources/runtime/nginx/sbin/nginx`;
  }
  const mysqlFormula = resolveMysqlFormula(version);
  if (source === 'brew' && mysqlFormula) {
    return `/opt/homebrew/opt/${mysqlFormula}/bin/mysqld_safe`;
  }
  if (source === 'github-pkg' || !mysqlFormula) {
    return `/opt/sparkstackforge/mysql-${cleanVer}/bin/mysqld_safe`;
  }
  return `/Applications/${APP_NAME}.app/Contents/Resources/runtime/mysql/bin/mysqld_safe`;
}

export function generateInstallScript(state: StackState): string {
  const safeRepo = safeRepoSlug(state.dmgConfig.githubRepo);
  const safeName = sanitizeFilenameSegment(state.dmgConfig.appName.replace(/\s+/g, ''));
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  const mysqlVersion = state.services.find((s) => s.id === 'mysql')?.version ?? '9.7.4 LTS';
  const mysqlFormula = resolveMysqlFormula(mysqlVersion);
  const brewMap: Record<string, string | null> = {
    nginx: 'nginx',
    apache: 'httpd',
    php: 'php',
    node: 'node',
    mysql: mysqlFormula,
  };
  const modularServices = state.services.filter((s) =>
    ['apache', 'nginx', 'php', 'mysql', 'node'].includes(s.id)
  );
  const brewDeps = [
    ...modularServices
      .filter((s) => (s.source ?? 'native') === 'brew')
      .map((s) => brewMap[s.id])
      .filter((pkg): pkg is string => Boolean(pkg)),
    ...(state.dmgConfig.includeHomebrewFallback
      ? ['composer', 'python@3.15', 'dnsmasq', 'openssl@3']
      : []),
  ];
  const githubPkgServices = modularServices.filter((s) => s.source === 'github-pkg');
  const nativeServices = modularServices.filter((s) => (s.source ?? 'native') === 'native');

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `echo "Configuring ${APP_NAME} ${APP_VERSION} modular stack for macOS ${state.dmgConfig.minMacOS}+..."`,
    `APP_RES="/Applications/${safeName}.app/Contents/Resources"`,
    `ARCH="$(uname -m)"`,
    `SOURCE_REPO="${safeRepo}"`,
    '',
    '# Per-service runtime sources:',
    ...modularServices.map(
      (s) => `#   - ${s.id}: ${s.source ?? 'native'} (${sanitizeConfigLine(s.version)})`
    ),
    '',
    ...(brewDeps.length > 0
      ? [
          '# Homebrew components',
          'if ! command -v brew >/dev/null 2>&1; then',
          '  echo "Homebrew not found. Install Homebrew first: https://brew.sh"',
          '  exit 1',
          'fi',
          `brew install ${Array.from(new Set(brewDeps)).join(' ')}`,
          '# Optional pinned Node.js LTS lines (20-26): brew install node@24 node@22 (20.20.2 is EOL)',
          '# Optional pinned Python lines (3.10-3.15): brew install python@3.14 python@3.13 python@3.12 python@3.11',
          'corepack enable && corepack prepare yarn@4.19.0 --activate || true',
          '',
        ]
      : []),
    ...(githubPkgServices.length > 0
      ? [
          '# Modular GitHub Actions .pkg components',
          'install_github_pkg() {',
          '  local pattern="$1"',
          '  local local_pkg=""',
          '  if [[ -d "${APP_RES}/packages" ]]; then',
          '    local_pkg="$(find "${APP_RES}/packages" -maxdepth 1 -name "${pattern}" | head -n 1 || true)"',
          '  fi',
          '  if [[ -z "${local_pkg}" && -d "packages" ]]; then',
          '    local_pkg="$(find "packages" -maxdepth 1 -name "${pattern}" | head -n 1 || true)"',
          '  fi',
          '  if [[ -n "${local_pkg}" ]]; then',
          '    echo "Installing bundled modular PKG: ${local_pkg}"',
          '    sudo installer -pkg "${local_pkg}" -target /',
          '  elif command -v gh >/dev/null 2>&1; then',
          '    (',
          '      set -euo pipefail',
          '      tmpdir="$(mktemp -d)"',
          '      trap \'rm -rf "${tmpdir}"\' EXIT',
          '      gh release download --repo "${SOURCE_REPO}" --pattern "${pattern}" --dir "${tmpdir}" --clobber',
          '      gh release download --repo "${SOURCE_REPO}" --pattern "${pattern}.sha256" --dir "${tmpdir}" --clobber || true',
          '      fetched="$(find "${tmpdir}" -maxdepth 1 -name "${pattern}" | head -n 1 || true)"',
          '      if [[ -n "${fetched}" ]]; then',
          '        if [[ -f "${fetched}.sha256" ]]; then (cd "${tmpdir}" && shasum -a 256 -c "$(basename "${fetched}.sha256")"); fi',
          '        sudo installer -pkg "${fetched}" -target /',
          '      fi',
          '    )',
          '  else',
          '    echo "No local .pkg matched ${pattern}. Install gh CLI or run the GitHub PKG workflow first."',
          '  fi',
          '}',
          ...githubPkgServices.map((s) => {
            const cleanVer = s.version.split(' ')[0];
            const pkgPrefix = s.id === 'node'
              ? `node-${cleanVer.split('.')[0]}.*`
              : s.id === 'php'
                ? `php-${cleanVer.split('.').slice(0, 2).join('.')}.*`
                : `${s.id}-${cleanVer}`;
            return `install_github_pkg "sparkstackforge-${pkgPrefix}-*-\${ARCH}.pkg"`;
          }),
          '',
        ]
      : []),
    ...(nativeServices.length > 0
      ? [
          `# Native bundled components: ${nativeServices.map((s) => s.id).join(', ')}`,
          '# Expected under ${APP_RES}/runtime/ (no system-wide package overwrite).',
          '',
        ]
      : []),
    `mkdir -p "${sanitizeShellValue(state.dmgConfig.rootPath)}"`,
    'sudo mkdir -p /etc/resolver',
    `sudo cp configs/resolver-${safeTld} /etc/resolver/${safeTld}`,
    ...(state.dmgConfig.installLaunchAgents
      ? [
          'mkdir -p "${HOME}/Library/LaunchAgents"',
          'cp launchd/*.plist "${HOME}/Library/LaunchAgents/"',
        ]
      : []),
    'bash scripts/setup-ssl.sh',
    `echo "${APP_NAME} ${APP_VERSION} installation complete."`,
  ].join('\n');
}

export function generateLaunchdPlist(
  bundleId: string,
  label: string,
  programArgs: string[]
): string {
  const argXml = programArgs
    .map((a) => `        <string>${sanitizeXml(a)}</string>`)
    .join('\n');
  const safeLabel = sanitizeXml(`${bundleId}.${label}`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `    <key>Label</key><string>${safeLabel}</string>`,
    '    <key>ProgramArguments</key>',
    '    <array>',
    argXml,
    '    </array>',
    '    <key>RunAtLoad</key><true/>',
    '    <key>KeepAlive</key><false/>',
    '</dict>',
    '</plist>',
  ].join('\n');
}

export function generateBuilderReadme(state: StackState): string {
  const safeName = sanitizeConfigLine(state.dmgConfig.appName);
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  const sourcesLine = state.services
    .filter((s) => ['apache', 'nginx', 'php', 'mysql', 'node'].includes(s.id))
    .map((s) => `- **${s.name}** \`${sanitizeConfigLine(s.version)}\`: \`${s.source ?? 'native'}\``)
    .join('\n');
  return [
    `# ${safeName} ${APP_VERSION} — macOS ${state.dmgConfig.minMacOS}+ Universal DMG & Modular PKG Builder`,
    '',
    'Unified local web development stack bundle supporting **per-service modular runtime sources** (`native`, `brew`, or `github-pkg`) for **Apache 2.4.72**, **Nginx 1.30.9 (stable)**, **PHP 8.1–8.6**, **Node.js LTS 20–26**, and **MySQL 5.7–9.7 (9.7 LTS default & 8.4 LTS)**, plus **Python 3.10–3.15**, **DNS (dnsmasq)**, **macOS Keychain SSL CA (397-day leaf policy)**, and **Virtual Hosts**.',
    '',
    '## Active Modular Sources',
    sourcesLine,
    '',
    '## GitHub Actions Workflows (`.github/workflows/`)',
    '- `build-macos-dmg.yml`: Universal DMG runner (`macos-15`, `checkout@v7`, `upload-artifact@v7`, `download-artifact@v8`, `action-gh-release@v3`) that embeds pre-built modular `.pkg` installers inside the `.dmg`.',
    '- `build-pkg-apache.yml`: Separate Apache 2.4.72 / 2.4.66 modular `.pkg` builder (`arm64` + `x86_64`).',
    '- `build-pkg-nginx.yml`: Separate Nginx 1.30.9 / 1.31.11 / 1.28.4 modular `.pkg` builder (`arm64` + `x86_64`).',
    '- `build-pkg-php.yml`: Separate PHP 8.1–8.6 matrix modular `.pkg` builder (`arm64` + `x86_64`).',
    '- `build-pkg-mysql.yml`: Separate MySQL 5.7–9.7 (`mysql@9.7` LTS default, `mysql@8.4` LTS, `mysql@8.0` EOL) modular `.pkg` builder (`arm64` + `x86_64`).',
    '- `build-pkg-nodejs.yml`: Separate Node.js LTS 20–26 modular `.pkg` builder (`arm64` + `x86_64`, verified via `SHASUMS256.txt`).',
    '- `ci-lint.yml`: TypeScript check, unit tests, production build, `actionlint v1.7.12`, and lightweight **MegaLinter v10** (`ci_light` + `.mega-linter.yml`, excluding Java/C++).',
    '- `ci-security.yml`: **zizmor** workflow audit, **Gitleaks v3** secret scan, **CodeQL v4**, and **Dependency Review v5**.',
    '',
    '## Target Requirements',
    `- Minimum OS: macOS ${state.dmgConfig.minMacOS} Monterey or later`,
    `- Architecture: ${state.dmgConfig.architectures === 'universal' ? 'Universal Binary (arm64 Apple Silicon + x86_64 Intel)' : state.dmgConfig.architectures}`,
    `- Bundle Identifier: \`${sanitizeConfigLine(state.dmgConfig.bundleId)}\``,
    `- Default TLD: \`.${safeTld}\``,
    '',
    '## Build the Universal .dmg on macOS',
    '```bash',
    'chmod +x build-universal-dmg.sh scripts/*.sh',
    './build-universal-dmg.sh',
    '```',
  ].join('\n');
}

export function generateAllBundleFiles(state: StackState): Record<string, string> {
  const safeName = sanitizeFilenameSegment(state.dmgConfig.appName.replace(/\s+/g, ''));
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  const nginxSvc = state.services.find((s) => s.id === 'nginx');
  const mysqlSvc = state.services.find((s) => s.id === 'mysql');

  const files: Record<string, string> = {
    'Package.swift': generatePackageSwift(state.dmgConfig),
    [`Sources/${safeName}App.swift`]: generateSwiftAppShell(state),
    'build-universal-dmg.sh': generateUniversalDmgScript(state.dmgConfig),
    '.mega-linter.yml': generateMegaLinterConfig(),
    '.github/workflows/build-macos-dmg.yml': generateGitHubWorkflow(state.dmgConfig),
    '.github/workflows/build-pkg-apache.yml': generateApachePkgWorkflow(state.dmgConfig),
    '.github/workflows/build-pkg-nginx.yml': generateNginxPkgWorkflow(state.dmgConfig),
    '.github/workflows/build-pkg-php.yml': generatePhpPkgWorkflow(state.dmgConfig),
    '.github/workflows/build-pkg-mysql.yml': generateMysqlPkgWorkflow(state.dmgConfig),
    '.github/workflows/build-pkg-nodejs.yml': generateNodePkgWorkflow(state.dmgConfig),
    '.github/workflows/ci-lint.yml': generateCiLintWorkflow(),
    '.github/workflows/ci-security.yml': generateCiSecurityWorkflow(),
    'scripts/verify-and-stage-pkgs.sh': generateVerifyStagePkgsScript(),
    'scripts/install-stack.sh': generateInstallScript(state),
    'scripts/setup-ssl.sh': generateSslScript(state),
    'scripts/mysql-reset-root.sh': generateMysqlRootRecoveryScript(
      mysqlSvc?.version ?? '9.7.4 LTS'
    ),
    'scripts/setup-python.sh': generatePythonVenvScript(
      state.services.find((s) => s.id === 'python')?.version ?? '3.15.3',
      state.services.find((s) => s.id === 'python')?.dataPath ?? '/Users/dev/Sites/python-apps'
    ),
    'configs/nginx.conf': generateNginxMainConfig(state),
    'configs/httpd.conf': generateApacheMainConfig(state),
    'configs/php.ini': generatePhpIni(state),
    'configs/my.cnf': generateMysqlConfig(state),
    'configs/init-mysql.sql': generateMysqlInitSql(state.databases, state.mysqlUsers),
    'configs/dnsmasq.conf': generateDnsmasqConfig(state),
    [`configs/resolver-${safeTld}`]: generateResolverFile(state),
    [`launchd/${sanitizeFilenameSegment(state.dmgConfig.bundleId)}.nginx.plist`]:
      generateLaunchdPlist(state.dmgConfig.bundleId, 'nginx', [
        resolveLaunchdBinary(
          'nginx',
          nginxSvc?.source ?? 'native',
          nginxSvc?.version ?? '1.30.9'
        ),
        '-g',
        'daemon off;',
      ]),
    [`launchd/${sanitizeFilenameSegment(state.dmgConfig.bundleId)}.mysql.plist`]:
      generateLaunchdPlist(state.dmgConfig.bundleId, 'mysql', [
        resolveLaunchdBinary(
          'mysql',
          mysqlSvc?.source ?? 'native',
          mysqlSvc?.version ?? '9.7.4 LTS'
        ),
      ]),
    [`launchd/${sanitizeFilenameSegment(state.dmgConfig.bundleId)}.dnsmasq.plist`]:
      generateLaunchdPlist(state.dmgConfig.bundleId, 'dnsmasq', [
        '/opt/homebrew/opt/dnsmasq/sbin/dnsmasq',
        '--keep-in-foreground',
      ]),
    'README.md': generateBuilderReadme(state),
    'CHANGELOG.md': `# Changelog\n\n## ${APP_VERSION}\n- Renamed project to ${APP_NAME} with seamless local state migration.\n- Upgraded MySQL catalog to **5.7–9.7** (\`9.7.4 LTS\` default, \`9.7.2 LTS\`, \`8.4.13 LTS\`, \`8.0.46 (EOL)\`, \`5.7.44 (EOL)\`).\n- Added per-service modular runtime source selection (\`native\`, \`brew\`, \`github-pkg\`) for Apache, Nginx, PHP 8.1–8.6, MySQL 5.7–9.7, and Node.js LTS 20–26.\n- Upgraded all GitHub Actions to latest December 2026 Node 24+ majors (\`checkout@v7\`, \`upload-artifact@v7\`, \`download-artifact@v8\`, \`setup-node@v7\`, \`action-gh-release@v3\`).\n- Added **MegaLinter v10** (\`ci_light\` + \`.mega-linter.yml\`, excluding Java/C++), **actionlint v1.7.12**, **zizmor**, **Gitleaks v3**, **CodeQL v4**, and **Dependency Review v5** CI workflows.\n- Enforced macOS 12+ compliant 397-day TLS leaf certificate validity (Apple HT211025).\n- Configured ${state.vhosts.length} virtual host(s) targeting macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures}).\n`,
  };

  for (const cert of state.certificates) {
    files[`configs/ssl/${sanitizeFilenameSegment(cert.commonName)}.cnf`] =
      generateOpenSslSanConfig(cert, state.rootCa);
  }

  for (const script of state.installedScripts) {
    files[`scripts/install-${sanitizeFilenameSegment(script.domain)}.sh`] =
      script.installScript;
  }

  return files;
}
