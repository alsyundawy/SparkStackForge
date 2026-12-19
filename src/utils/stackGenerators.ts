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
    `# ${APP_NAME} ${APP_VERSION} my.cnf — MySQL ${sanitizeConfigLine(mysql?.version ?? '8.4.13 LTS')}`,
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

export function generateMysqlRootRecoveryScript(): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `# ${APP_NAME} ${APP_VERSION} — macOS MySQL 8.4 LTS Root Password Recovery`,
    'echo "1. Stopping active MySQL service..."',
    'brew services stop mysql@8.4 || true',
    '',
    'echo "2. Starting MySQL safely without grant tables (loopback/socket only)..."',
    'MYSQLD_SAFE="$(brew --prefix mysql@8.4)/bin/mysqld_safe"',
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
    "ALTER USER 'root'@'localhost' IDENTIFIED WITH caching_sha2_password BY '${ESCAPED_PW}';",
    "ALTER USER 'root'@'127.0.0.1' IDENTIFIED WITH caching_sha2_password BY '${ESCAPED_PW}';",
    'FLUSH PRIVILEGES;',
    'SQL',
    'unset NEW_PW ESCAPED_PW',
    '',
    'echo "4. Stopping recovery process and restarting MySQL normally..."',
    'kill "${MYSQL_PID}" || true',
    'wait "${MYSQL_PID}" 2>/dev/null || true',
    'brew services start mysql@8.4',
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

export function generateGitHubWorkflow(config: DmgBuildConfig): string {
  const safeName = sanitizeFilenameSegment(config.appName.replace(/\s+/g, ''));
  return [
    'name: Build macOS Universal DMG',
    '',
    'on:',
    '  workflow_dispatch:',
    '  push:',
    '    tags: ["v*"]',
    '',
    'jobs:',
    '  build-dmg:',
    '    runs-on: macos-14',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: Verify Xcode & Swift toolchain',
    '        run: xcodebuild -version && swift --version',
    '      - name: Build Universal DMG (arm64 + x86_64)',
    '        run: chmod +x build-universal-dmg.sh && ./build-universal-dmg.sh',
    '      - name: Upload DMG Artifact',
    '        uses: actions/upload-artifact@v4',
    '        with:',
    `          name: ${safeName}-${sanitizeFilenameSegment(config.version)}-macOS${config.minMacOS}+-${config.architectures}`,
    '          path: dist/*.dmg*',
  ].join('\n');
}

export function generateInstallScript(state: StackState): string {
  const brewDeps = [
    'nginx',
    'httpd',
    'php',
    'composer',
    'node',
    'python@3.15',
    'mysql@8.4',
    'dnsmasq',
    'openssl@3',
  ];
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `echo "Configuring ${APP_NAME} ${APP_VERSION} environment for macOS ${state.dmgConfig.minMacOS}+..."`,
    ...(state.dmgConfig.includeHomebrewFallback
      ? [
          'if ! command -v brew >/dev/null 2>&1; then',
          '  echo "Homebrew not found. Install Homebrew first: https://brew.sh"',
          '  exit 1',
          'fi',
          `brew install ${brewDeps.join(' ')}`,
          '# Optional pinned Node.js LTS lines (20-26): brew install node@24 node@22 (20.20.2 is EOL)',
          '# Optional pinned Python lines (3.10-3.15): brew install python@3.14 python@3.13 python@3.12 python@3.11',
          'corepack enable && corepack prepare yarn@4.19.0 --activate || true',
        ]
      : ['# Bundled binary mode: expects pre-packaged runtimes inside Contents/Resources.']),
    '',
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
  return [
    `# ${safeName} ${APP_VERSION} — macOS ${state.dmgConfig.minMacOS}+ Universal DMG Builder`,
    '',
    'Unified local web development stack bundle containing **Apache 2.4.72**, **Nginx 1.30.9 (stable)**, **PHP 8.1–8.6**, **Node.js LTS 20–26** (`26.15.1 LTS` Active, `24.24.0 LTS` & `22.24.0 LTS` Maintenance, `20.20.2` EOL legacy), **MySQL 8.4.13 LTS**, **DNS (dnsmasq)**, **macOS Keychain SSL CA (397-day leaf policy)**, and **Virtual Hosts**.',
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
    '',
    'Or push this folder to GitHub and trigger `.github/workflows/build-macos-dmg.yml` on `macos-14` to download the compiled `.dmg` artifact automatically.',
  ].join('\n');
}

export function generateAllBundleFiles(state: StackState): Record<string, string> {
  const safeName = sanitizeFilenameSegment(state.dmgConfig.appName.replace(/\s+/g, ''));
  const safeTld =
    sanitizeConfigLine(state.dnsSettings.tld).replace(/[^a-zA-Z0-9-]/g, '') || 'test';

  const files: Record<string, string> = {
    'Package.swift': generatePackageSwift(state.dmgConfig),
    [`Sources/${safeName}App.swift`]: generateSwiftAppShell(state),
    'build-universal-dmg.sh': generateUniversalDmgScript(state.dmgConfig),
    '.github/workflows/build-macos-dmg.yml': generateGitHubWorkflow(state.dmgConfig),
    'scripts/install-stack.sh': generateInstallScript(state),
    'scripts/setup-ssl.sh': generateSslScript(state),
    'scripts/mysql-reset-root.sh': generateMysqlRootRecoveryScript(),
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
        '/opt/homebrew/opt/nginx/bin/nginx',
        '-g',
        'daemon off;',
      ]),
    [`launchd/${sanitizeFilenameSegment(state.dmgConfig.bundleId)}.mysql.plist`]:
      generateLaunchdPlist(state.dmgConfig.bundleId, 'mysql', [
        '/opt/homebrew/opt/mysql@8.4/bin/mysqld_safe',
      ]),
    [`launchd/${sanitizeFilenameSegment(state.dmgConfig.bundleId)}.dnsmasq.plist`]:
      generateLaunchdPlist(state.dmgConfig.bundleId, 'dnsmasq', [
        '/opt/homebrew/opt/dnsmasq/sbin/dnsmasq',
        '--keep-in-foreground',
      ]),
    'README.md': generateBuilderReadme(state),
    'CHANGELOG.md': `# Changelog\n\n## ${APP_VERSION}\n- Renamed project to ${APP_NAME} with seamless local state migration.\n- Updated runtime stack to Apache 2.4.72, Nginx 1.30.9 (stable), PHP 8.1–8.6, Node.js LTS 20–26 (26.15.1 LTS, 24.24.0 LTS, 22.24.0 LTS, 20.20.2 EOL), Python 3.10–3.15 (3.15.3 default), Yarn 4.19.0 / npm 11.21.3, and MySQL 8.4.13 LTS.\n- Added MySQL Password Reset & root recovery script, native phpMyAdmin-style Data Explorer GUI, npm/Yarn package updater, and 1-click Apps & Frameworks installer (WordPress, Joomla, Drupal, AdminLTE, Laravel, Symfony, CodeIgniter, CakePHP, phpMyAdmin, Django, FastAPI, Flask).\n- Enforced macOS 12+ compliant 397-day TLS leaf certificate validity (Apple HT211025).\n- Configured ${state.vhosts.length} virtual host(s) targeting macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures}).\n`,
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
