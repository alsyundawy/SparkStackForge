import type {
  DnsRecord,
  DmgBuildConfig,
  MysqlDatabase,
  MysqlUser,
  SslCertificate,
  StackState,
  VirtualHost,
} from '../types/stack';

function sanitizeShellValue(value: string): string {
  return value.replace(/['"`$\\]/g, '');
}

function sanitizeSqlIdentifier(value: string): string {
  return value.replace(/`/g, '').replace(/[^a-zA-Z0-9_*]/g, '');
}

function sanitizeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}

export function generateNginxVhostConfig(vhost: VirtualHost, sslDir: string): string {
  const serverNames = [vhost.domain, ...vhost.aliases].join(' ');
  const certFile = `${sslDir}/${vhost.domain}.pem`;
  const keyFile = `${sslDir}/${vhost.domain}-key.pem`;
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
      `# Virtual Host: ${vhost.domain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
      'server {',
      '    listen 80;',
      '    listen [::]:80;',
      `    server_name ${serverNames};`,
      vhost.engine !== 'proxy' ? `    root "${vhost.documentRoot}";` : '',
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
    `# Virtual Host: ${vhost.domain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
    redirectBlock + 'server {',
    `    listen 443 ssl${http2Directive};`,
    `    listen [::]:443 ssl${http2Directive};`,
    `    server_name ${serverNames};`,
    vhost.engine !== 'proxy' ? `    root "${vhost.documentRoot}";` : '',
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
  const aliasLine =
    vhost.aliases.length > 0 ? `    ServerAlias ${vhost.aliases.join(' ')}` : null;
  const certFile = `${sslDir}/${vhost.domain}.pem`;
  const keyFile = `${sslDir}/${vhost.domain}-key.pem`;

  const bodyLines =
    vhost.engine === 'proxy'
      ? [
          '    ProxyPreserveHost On',
          `    ProxyPass / http://127.0.0.1:${vhost.proxyTargetPort ?? 3001}/`,
          `    ProxyPassReverse / http://127.0.0.1:${vhost.proxyTargetPort ?? 3001}/`,
        ]
      : [
          `    DocumentRoot "${vhost.documentRoot}"`,
          `    <Directory "${vhost.documentRoot}">`,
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
    `# Virtual Host: ${vhost.domain} (${vhost.enabled ? 'enabled' : 'disabled'})`,
    '<VirtualHost *:8080>',
    `    ServerName ${vhost.domain}`,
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
    `    ServerName ${vhost.domain}`,
    ...(aliasLine ? [aliasLine] : []),
    vhost.http2 ? '    Protocols h2 http/1.1' : '    Protocols http/1.1',
    '    SSLEngine on',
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
    `# Generated by StackForge for macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures})`,
    `# Nginx ${nginx?.version ?? '1.27.3'}`,
    'worker_processes auto;',
    'events {',
    '    worker_connections 1024;',
    '}',
    '',
    'http {',
    '    include mime.types;',
    '    default_type application/octet-stream;',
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
    `# Generated by StackForge for macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures})`,
    `# Apache HTTP Server ${apache?.version ?? '2.4.62'}`,
    `Listen ${apache?.port ?? 8080}`,
    `Listen ${apache?.sslPort ?? 8443}`,
    'ServerName localhost',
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
    `; StackForge php.ini — PHP ${php?.version ?? '8.4.2'}`,
    '[PHP]',
    `memory_limit = ${p.memoryLimit}`,
    `upload_max_filesize = ${p.uploadMaxFilesize}`,
    `post_max_size = ${p.postMaxSize}`,
    `max_execution_time = ${p.maxExecutionTime}`,
    `display_errors = ${p.displayErrors ? 'On' : 'Off'}`,
    'error_reporting = E_ALL',
    `date.timezone = ${p.timezone}`,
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
    `# StackForge my.cnf — MySQL ${mysql?.version ?? '8.4.3 LTS'}`,
    '[mysqld]',
    `port = ${mysql?.port ?? 3306}`,
    `bind-address = ${m.bindAddress}`,
    `datadir = "${mysql?.dataPath ?? '/var/lib/mysql'}"`,
    `max_connections = ${m.maxConnections}`,
    `innodb_buffer_pool_size = ${m.innodbBufferPoolMb}M`,
    `slow_query_log = ${m.slowQueryLog ? '1' : '0'}`,
    `sql_mode = "${m.sqlMode}"`,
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
      `CREATE DATABASE IF NOT EXISTS \`${sanitizeSqlIdentifier(db.name)}\` CHARACTER SET ${db.charset} COLLATE ${db.collation};`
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
        `CREATE USER IF NOT EXISTS '${safeUser}'@'${safeHost}' IDENTIFIED WITH ${u.authPlugin} BY 'change_me_local';`,
        ...grants,
      ];
    });

  return [
    '-- StackForge MySQL Initialization Script',
    ...dbLines,
    '',
    ...userLines,
    'FLUSH PRIVILEGES;',
  ].join('\n');
}

export function generateDnsmasqConfig(state: StackState): string {
  const dns = state.services.find((s) => s.id === 'dns');
  const d = state.dnsSettings;
  const activeRecords = state.dnsRecords.filter((r) => r.enabled);

  const recordLines = activeRecords.map((r: DnsRecord) => {
    const cleanHost = r.host.replace(/^\*\./, '');
    if (r.type === 'A' || r.type === 'AAAA') {
      return `address=/${cleanHost}/${r.value}`;
    }
    if (r.type === 'CNAME') {
      return `cname=${r.host},${r.value}`;
    }
    if (r.type === 'MX') {
      const [prio, target] = r.value.split(/\s+/);
      return `mx-host=${r.host},${target},${prio}`;
    }
    return `txt-record=${r.host},"${r.value.replace(/"/g, '')}"`;
  });

  return [
    `# StackForge dnsmasq.conf — Local DNS ${dns?.version ?? '2.90'}`,
    `port=${dns?.port ?? 5354}`,
    `listen-address=${d.listenAddress}`,
    'bind-interfaces',
    `cache-size=${d.cacheSize}`,
    'no-resolv',
    ...d.upstreamServers.map((s) => `server=${s}`),
    ...(d.wildcardEnabled ? [`address=/.${d.tld}/127.0.0.1`] : []),
    '',
    '# Managed Zone Records',
    ...recordLines,
  ].join('\n');
}

export function generateResolverFile(state: StackState): string {
  const dns = state.services.find((s) => s.id === 'dns');
  return [
    `# Install to /etc/resolver/${state.dnsSettings.tld}`,
    `nameserver ${state.dnsSettings.listenAddress}`,
    `port ${dns?.port ?? 5354}`,
  ].join('\n');
}

export function generateOpenSslSanConfig(cert: SslCertificate): string {
  const altNames = cert.sans
    .map((san, idx) => `DNS.${idx + 1} = ${san}`)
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
    'C = ID',
    'O = StackForge Local',
    `CN = ${cert.commonName}`,
    '',
    '[req_ext]',
    'subjectAltName = @alt_names',
    'basicConstraints = CA:FALSE',
    'keyUsage = digitalSignature, nonRepudiation, keyEncipherment, dataEncipherment',
    'extendedKeyUsage = serverAuth',
    '',
    '[alt_names]',
    altNames,
  ].join('\n');
}

export function generateSslScript(state: StackState): string {
  const caPath = state.rootCa.certPath;
  const sslDir = state.services.find((s) => s.id === 'ssl')?.dataPath ?? './ssl';
  const certs = state.certificates.filter((c) => c.status !== 'revoked');

  const lines = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `SSL_DIR="${sanitizeShellValue(sslDir)}"`,
    `CA_CERT="${sanitizeShellValue(caPath)}"`,
    'CA_KEY="${SSL_DIR}/rootCA-key.pem"',
    'mkdir -p "${SSL_DIR}/certs"',
    '',
    'if [[ ! -f "${CA_CERT}" ]]; then',
    '  openssl genrsa -out "${CA_KEY}" 4096',
    `  openssl req -x509 -new -nodes -key "\${CA_KEY}" -sha256 -days ${state.rootCa.validityYears * 365} -subj "/C=${state.rootCa.country}/O=${sanitizeShellValue(state.rootCa.organization)}/CN=${sanitizeShellValue(state.rootCa.commonName)}" -out "\${CA_CERT}"`,
    '  sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${CA_CERT}"',
    'fi',
    '',
    ...certs.map((c) => {
      const keyGen =
        c.algorithm === 'ECDSA-P256'
          ? `openssl ecparam -name prime256v1 -genkey -noout -out "\${SSL_DIR}/${c.commonName}-key.pem"`
          : `openssl genrsa -out "\${SSL_DIR}/${c.commonName}-key.pem" ${c.algorithm === 'RSA-4096' ? '4096' : '2048'}`;
      return [
        `# Certificate: ${c.commonName} (${c.algorithm})`,
        keyGen,
        `openssl req -new -key "\${SSL_DIR}/${c.commonName}-key.pem" -config "\${SSL_DIR}/${c.commonName}.cnf" -out "\${SSL_DIR}/${c.commonName}.csr"`,
        `openssl x509 -req -in "\${SSL_DIR}/${c.commonName}.csr" -CA "\${CA_CERT}" -CAkey "\${CA_KEY}" -CAcreateserial -out "\${SSL_DIR}/${c.commonName}.pem" -days 825 -sha256 -extensions req_ext -extfile "\${SSL_DIR}/${c.commonName}.cnf"`,
        '',
      ].join('\n');
    }),
  ];

  return lines.join('\n');
}

export function generateUniversalDmgScript(config: DmgBuildConfig): string {
  const safeName = sanitizeShellValue(config.appName).replace(/\s+/g, '');
  const safeVolume = sanitizeShellValue(config.volumeName);
  const dmgFilename = `${safeName}-${config.version}-macOS${config.minMacOS}+-${config.architectures}.dmg`;
  const archFlags =
    config.architectures === 'universal'
      ? '--arch arm64 --arch x86_64'
      : `--arch ${config.architectures}`;

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `APP_NAME="${safeName}"`,
    `BUNDLE_ID="${sanitizeShellValue(config.bundleId)}"`,
    `VERSION="${sanitizeShellValue(config.version)}"`,
    `MIN_MACOS="${config.minMacOS}"`,
    `ARCH_TARGET="${config.architectures}"`,
    `VOLUME_NAME="${safeVolume}"`,
    `DMG_OUT="dist/${dmgFilename}"`,
    'STAGING_DIR="build/dmg-staging"',
    'APP_BUNDLE="build/${APP_NAME}.app"',
    '',
    'export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"',
    'mkdir -p build dist "${STAGING_DIR}"',
    '',
    'echo "Building SwiftUI shell (${ARCH_TARGET}) for macOS ${MIN_MACOS}+..."',
    `swift build -c release ${archFlags} -Xcc -mmacosx-version-min=${config.minMacOS} -Xswiftc -target-min-inlining-version -Xswiftc min`,
    '',
    'BIN_PATH="$(swift build -c release --show-bin-path ' + archFlags + ')/${APP_NAME}"',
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
    `  <key>CFBundleVersion</key><string>${sanitizeShellValue(config.buildNumber)}</string>`,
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
  const safeName = sanitizeShellValue(config.appName).replace(/\s+/g, '');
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
  const safeName = sanitizeShellValue(state.dmgConfig.appName).replace(/\s+/g, '');
  const activeServices = state.services
    .filter((s) => s.id !== 'ssl')
    .map((s) => `        StackItem(name: "${s.name}", port: ${s.port})`)
    .join(',\n');

  return [
    'import SwiftUI',
    '',
    'struct StackItem: Identifiable {',
    '    let id = UUID()',
    '    let name: String',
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
    `                Text("${safeName} — macOS ${state.dmgConfig.minMacOS}+ Universal")`,
    '                    .font(.headline)',
    '                List(items) { item in',
    '                    HStack {',
    '                        Text(item.name)',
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
    '            .frame(minWidth: 420, minHeight: 360)',
    '        }',
    '    }',
    '}',
  ].join('\n');
}

export function generateGitHubWorkflow(config: DmgBuildConfig): string {
  const safeName = sanitizeShellValue(config.appName).replace(/\s+/g, '');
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
    `          name: ${safeName}-macOS${config.minMacOS}+-${config.architectures}`,
    '          path: dist/*.dmg*',
  ].join('\n');
}

export function generateInstallScript(state: StackState): string {
  const brewDeps = ['nginx', 'httpd', 'php', 'node', 'mysql', 'dnsmasq', 'openssl'];
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `echo "Configuring StackForge environment for macOS ${state.dmgConfig.minMacOS}+..."`,
    ...(state.dmgConfig.includeHomebrewFallback
      ? [
          'if ! command -v brew >/dev/null 2>&1; then',
          '  echo "Homebrew not found. Install Homebrew first: https://brew.sh"',
          '  exit 1',
          'fi',
          `brew install ${brewDeps.join(' ')}`,
        ]
      : ['# Bundled binary mode: expects pre-packaged runtimes inside Contents/Resources.']),
    '',
    `mkdir -p "${sanitizeShellValue(state.dmgConfig.rootPath)}"`,
    'sudo mkdir -p /etc/resolver',
    `sudo cp configs/resolver-${state.dnsSettings.tld} /etc/resolver/${state.dnsSettings.tld}`,
    ...(state.dmgConfig.installLaunchAgents
      ? [
          'mkdir -p "${HOME}/Library/LaunchAgents"',
          'cp launchd/*.plist "${HOME}/Library/LaunchAgents/"',
        ]
      : []),
    'bash scripts/setup-ssl.sh',
    'echo "StackForge installation complete."',
  ].join('\n');
}

export function generateLaunchdPlist(
  bundleId: string,
  label: string,
  programArgs: string[]
): string {
  const argXml = programArgs
    .map((a) => `        <string>${a}</string>`)
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `    <key>Label</key><string>${bundleId}.${label}</string>`,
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
  const safeName = state.dmgConfig.appName;
  return [
    `# ${safeName} — macOS ${state.dmgConfig.minMacOS}+ Universal DMG Builder`,
    '',
    'Unified local web development stack bundle containing **Apache**, **Nginx**, **PHP-FPM**, **Node.js**, **MySQL**, **DNS (dnsmasq)**, **Local SSL CA**, and **Virtual Hosts**.',
    '',
    '## Target Requirements',
    `- Minimum OS: macOS ${state.dmgConfig.minMacOS} Monterey or later`,
    `- Architecture: ${state.dmgConfig.architectures === 'universal' ? 'Universal Binary (arm64 Apple Silicon + x86_64 Intel)' : state.dmgConfig.architectures}`,
    `- Bundle Identifier: \`${state.dmgConfig.bundleId}\``,
    `- Default TLD: \`.${state.dnsSettings.tld}\``,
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
  const files: Record<string, string> = {
    'Package.swift': generatePackageSwift(state.dmgConfig),
    [`Sources/${sanitizeShellValue(state.dmgConfig.appName).replace(/\s+/g, '')}App.swift`]:
      generateSwiftAppShell(state),
    'build-universal-dmg.sh': generateUniversalDmgScript(state.dmgConfig),
    '.github/workflows/build-macos-dmg.yml': generateGitHubWorkflow(state.dmgConfig),
    'scripts/install-stack.sh': generateInstallScript(state),
    'scripts/setup-ssl.sh': generateSslScript(state),
    'configs/nginx.conf': generateNginxMainConfig(state),
    'configs/httpd.conf': generateApacheMainConfig(state),
    'configs/php.ini': generatePhpIni(state),
    'configs/my.cnf': generateMysqlConfig(state),
    'configs/init-mysql.sql': generateMysqlInitSql(state.databases, state.mysqlUsers),
    'configs/dnsmasq.conf': generateDnsmasqConfig(state),
    [`configs/resolver-${state.dnsSettings.tld}`]: generateResolverFile(state),
    [`launchd/${state.dmgConfig.bundleId}.nginx.plist`]: generateLaunchdPlist(
      state.dmgConfig.bundleId,
      'nginx',
      ['/opt/homebrew/opt/nginx/bin/nginx', '-g', 'daemon off;']
    ),
    [`launchd/${state.dmgConfig.bundleId}.mysql.plist`]: generateLaunchdPlist(
      state.dmgConfig.bundleId,
      'mysql',
      ['/opt/homebrew/opt/mysql/bin/mysqld_safe']
    ),
    [`launchd/${state.dmgConfig.bundleId}.dnsmasq.plist`]: generateLaunchdPlist(
      state.dmgConfig.bundleId,
      'dnsmasq',
      ['/opt/homebrew/opt/dnsmasq/sbin/dnsmasq', '--keep-in-foreground']
    ),
    'README.md': generateBuilderReadme(state),
    'CHANGELOG.md': `# Changelog\n\n## ${state.dmgConfig.version}\n- Initial macOS ${state.dmgConfig.minMacOS}+ (${state.dmgConfig.architectures}) stack bundle with Apache, Nginx, PHP, Node.js, MySQL, DNS, SSL, and ${state.vhosts.length} virtual host(s).\n`,
  };

  for (const cert of state.certificates) {
    files[`configs/ssl/${cert.commonName}.cnf`] = generateOpenSslSanConfig(cert);
  }

  return files;
}
