import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_NAME,
  APP_VERSION,
  DEFAULT_STACK_STATE,
  MYSQL_VERSION_OPTIONS,
  NODE_LTS_OPTIONS,
  NPM_VERSION,
  PHP_MAJOR_MINOR_OPTIONS,
  PYTHON_VERSION_OPTIONS,
  YARN_VERSION_OPTIONS,
  resolveServiceConfigPath,
} from '../data/defaults';
import { MODULAR_SERVICE_IDS } from '../types/stack';
import { SCRIPT_CATALOG } from '../data/scriptCatalog';
import {
  detectPortConflicts,
  validateAbsolutePath,
  validateBundleId,
  validateDbIdentifier,
  validateDnsValue,
  validateDomain,
  validateGithubRepo,
  validatePackageName,
  validatePasswordStrength,
  validatePort,
} from './validation';
import {
  MACOS_MAX_LEAF_CERT_DAYS,
  generateAllBundleFiles,
  generateApachePkgWorkflow,
  generateApacheVhostConfig,
  generateCiLintWorkflow,
  generateCiSecurityWorkflow,
  generateDnsmasqConfig,
  generateGitHubWorkflow,
  generateInstallScript,
  generateLaunchdPlist,
  generateMegaLinterConfig,
  generateMysqlInitSql,
  generateMysqlPkgWorkflow,
  generateMysqlResetPasswordSql,
  generateMysqlRootRecoveryScript,
  generateNginxMainConfig,
  generateNginxPkgWorkflow,
  generateNginxVhostConfig,
  generateNodePkgWorkflow,
  generateOpenSslSanConfig,
  generatePackageManagerCommand,
  generatePhpPkgWorkflow,
  generatePythonVenvScript,
  generateScriptInstallBash,
  generateSslScript,
  generateTableExportCsv,
  generateTableExportSql,
  generateUniversalDmgScript,
  generateVerifyStagePkgsScript,
  sanitizeFilenameSegment,
  sanitizeXml,
} from './stackGenerators';

test('SparkStackForge 1.1.4 branding and late-2026 runtime catalog are accurate', () => {
  assert.equal(APP_NAME, 'SparkStackForge');
  assert.equal(APP_VERSION, '1.1.4');
  assert.equal(DEFAULT_STACK_STATE.dmgConfig.appName, 'SparkStackForge');
  assert.equal(DEFAULT_STACK_STATE.dmgConfig.bundleId, 'com.sparkstackforge.macos');
  assert.equal(DEFAULT_STACK_STATE.dmgConfig.version, '1.1.4');

  const nginx = DEFAULT_STACK_STATE.services.find((s) => s.id === 'nginx');
  const apache = DEFAULT_STACK_STATE.services.find((s) => s.id === 'apache');
  const php = DEFAULT_STACK_STATE.services.find((s) => s.id === 'php');
  const mysql = DEFAULT_STACK_STATE.services.find((s) => s.id === 'mysql');
  const node = DEFAULT_STACK_STATE.services.find((s) => s.id === 'node');

  assert.equal(nginx?.version, '1.30.9');
  assert.equal(apache?.version, '2.4.72');
  assert.equal(mysql?.version, '9.7.4 LTS');
  assert.deepEqual([...MYSQL_VERSION_OPTIONS], [
    '9.7.4 LTS',
    '9.7.2 LTS',
    '8.4.13 LTS',
    '8.0.46 (EOL)',
    '5.7.44 (EOL)',
  ]);
  assert.equal(mysql?.availableVersions.length, 5);
  assert.equal(node?.version, '26.15.1 LTS');
  assert.deepEqual([...NODE_LTS_OPTIONS], [
    '26.15.1 LTS',
    '24.24.0 LTS',
    '22.24.0 LTS',
    '20.20.2 (EOL)',
  ]);
  assert.equal(node?.availableVersions.length, 4);
  assert.deepEqual([...PHP_MAJOR_MINOR_OPTIONS], ['8.6', '8.5', '8.4', '8.3', '8.2', '8.1']);
  assert.equal(php?.availableVersions.length, 6);
});

test('validateDomain enforces format, wildcards, and rejects control chars', () => {
  assert.equal(validateDomain('shop.test').valid, true);
  assert.equal(validateDomain('*.test', true).valid, true);
  assert.equal(validateDomain('*.test', false).valid, false);
  assert.equal(validateDomain('invalid domain').valid, false);
  assert.equal(validateDomain('app.test\nserver {}').valid, false);
  assert.equal(validateDomain('').valid, false);
});

test('validatePort checks bounds cleanly', () => {
  assert.equal(validatePort(80).valid, true);
  assert.equal(validatePort(443).valid, true);
  assert.equal(validatePort(65535).valid, true);
  assert.equal(validatePort(0).valid, false);
  assert.equal(validatePort(70000).valid, false);
});

test('validateAbsolutePath rejects relative, traversal, newline, and shell characters', () => {
  assert.equal(validateAbsolutePath('/Users/dev/Sites/app').valid, true);
  assert.equal(validateAbsolutePath('Sites/app').valid, false);
  assert.equal(validateAbsolutePath('/Users/dev/../../etc').valid, false);
  assert.equal(validateAbsolutePath('/Users/dev/$(rm)').valid, false);
  assert.equal(validateAbsolutePath('/Users/dev/app\nlocation /').valid, false);
});

test('validateDnsValue validates A, AAAA, CNAME, MX, and blocks newlines', () => {
  assert.equal(validateDnsValue('A', '127.0.0.1').valid, true);
  assert.equal(validateDnsValue('A', '999.0.0.1').valid, false);
  assert.equal(validateDnsValue('AAAA', '::1').valid, true);
  assert.equal(validateDnsValue('CNAME', 'app.test').valid, true);
  assert.equal(validateDnsValue('MX', '10 mail.test').valid, true);
  assert.equal(validateDnsValue('TXT', 'ok\naddress=/evil/1.2.3.4').valid, false);
});

test('validateDbIdentifier and validateBundleId enforce naming conventions', () => {
  assert.equal(validateDbIdentifier('app_local_2').valid, true);
  assert.equal(validateDbIdentifier('123bad').valid, false);
  assert.equal(validateBundleId('com.sparkstackforge.macos').valid, true);
  assert.equal(validateBundleId('single').valid, false);
});

test('detectPortConflicts reports duplicate running ports accurately', () => {
  const noConflicts = detectPortConflicts(
    DEFAULT_STACK_STATE.services,
    DEFAULT_STACK_STATE.nodeApps
  );
  assert.equal(noConflicts.length, 0);

  const collidingServices = DEFAULT_STACK_STATE.services.map((s) =>
    s.id === 'apache' ? { ...s, status: 'running' as const, port: 80 } : s
  );
  const conflicts = detectPortConflicts(collidingServices, DEFAULT_STACK_STATE.nodeApps);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].port, 80);
});

test('generateNginxVhostConfig supports PHP-FPM, reverse proxy, SSL, and strips injection', () => {
  const phpVhost = DEFAULT_STACK_STATE.vhosts[0];
  const nginxPhp = generateNginxVhostConfig(phpVhost, '/ssl');
  assert.match(nginxPhp, /server_name app\.test www\.app\.test;/);
  assert.match(nginxPhp, /fastcgi_pass 127\.0\.0\.1:9000;/);
  assert.match(nginxPhp, /listen 443 ssl http2;/);

  const injected = {
    ...phpVhost,
    documentRoot: '/Sites/app"\n  return 200 "evil',
  };
  const safeConf = generateNginxVhostConfig(injected, '/ssl');
  assert.doesNotMatch(safeConf, /\n\s*return 200/);
  assert.match(safeConf, /root "\/Sites\/app  return 200 evil";/);

  const proxyVhost = DEFAULT_STACK_STATE.vhosts[2];
  const nginxProxy = generateNginxVhostConfig(proxyVhost, '/ssl');
  assert.match(nginxProxy, /proxy_pass http:\/\/127\.0\.0\.1:3001;/);
});

test('generateApacheVhostConfig generates hardened HTTP and TLS 1.2+ SSL blocks', () => {
  const apacheVhost = DEFAULT_STACK_STATE.vhosts[1];
  const conf = generateApacheVhostConfig(apacheVhost, '/ssl');
  assert.match(conf, /<VirtualHost \*:8080>/);
  assert.match(conf, /<VirtualHost \*:8443>/);
  assert.match(conf, /SSLProtocol -all \+TLSv1\.2 \+TLSv1\.3/);
  assert.match(conf, /ServerName portal\.test/);
});

test('generateDnsmasqConfig and macOS SSL generator produce compliant configs', () => {
  const dnsConf = generateDnsmasqConfig(DEFAULT_STACK_STATE);
  assert.match(dnsConf, /address=\/\.test\/127\.0\.0\.1/);
  assert.match(dnsConf, /cname=www\.app\.test,app\.test/);

  const sanConf = generateOpenSslSanConfig(
    DEFAULT_STACK_STATE.certificates[0],
    DEFAULT_STACK_STATE.rootCa
  );
  assert.match(sanConf, /CN = app\.test/);
  assert.match(sanConf, /DNS\.1 = app\.test/);
  assert.match(sanConf, /authorityKeyIdentifier = keyid,issuer/);
  assert.match(sanConf, /extendedKeyUsage = serverAuth/);

  const sslScript = generateSslScript(DEFAULT_STACK_STATE);
  assert.match(sslScript, new RegExp(`-days ${MACOS_MAX_LEAF_CERT_DAYS}\\b`));
  assert.equal(MACOS_MAX_LEAF_CERT_DAYS <= 398, true);
  assert.match(sslScript, /chmod 600/);
});

test('sanitizeXml and sanitizeFilenameSegment neutralize injection and traversal', () => {
  assert.equal(sanitizeXml('<a&b>"\''), '&lt;a&amp;b&gt;&quot;&apos;');
  const plist = generateLaunchdPlist('com.test.app', 'svc', ['arg<1>&2']);
  assert.match(plist, /arg&lt;1&gt;&amp;2/);
  assert.equal(sanitizeFilenameSegment('../../etc/passwd'), 'etc-passwd');
});

test('generateMysqlInitSql creates databases and avoids static default passwords', () => {
  const sql = generateMysqlInitSql(
    DEFAULT_STACK_STATE.databases,
    DEFAULT_STACK_STATE.mysqlUsers
  );
  assert.match(sql, /CREATE DATABASE IF NOT EXISTS `app_local`/);
  assert.match(sql, /REPLACE_WITH_LOCAL_PASSWORD/);
  assert.match(sql, /FLUSH PRIVILEGES;/);
});

test('generateUniversalDmgScript targets macOS 12+ universal binary and lipo', () => {
  const script = generateUniversalDmgScript(DEFAULT_STACK_STATE.dmgConfig);
  assert.match(script, /--arch arm64 --arch x86_64/);
  assert.match(script, /-mmacosx-version-min=12\.0/);
  assert.match(script, /lipo -info/);
  assert.match(script, /hdiutil create/);
});

test('generateAllBundleFiles includes core stack configs, v1.1.4 CHANGELOG, and DMG pipeline', () => {
  const files = generateAllBundleFiles(DEFAULT_STACK_STATE);
  assert.ok('Package.swift' in files);
  assert.ok('build-universal-dmg.sh' in files);
  assert.ok('.github/workflows/build-macos-dmg.yml' in files);
  assert.ok('configs/nginx.conf' in files);
  assert.ok('configs/httpd.conf' in files);
  assert.ok('configs/dnsmasq.conf' in files);
  assert.ok('configs/init-mysql.sql' in files);
  assert.match(files['CHANGELOG.md'], /## 1\.1\.4/);
  assert.match(files['CHANGELOG.md'], /SparkStackForge/);
  assert.match(files['README.md'], /SparkStackForge 1\.1\.4/);
  assert.match(files['README.md'], /Node\.js LTS 20–26/);
  const nginxMain = generateNginxMainConfig(DEFAULT_STACK_STATE);
  assert.match(nginxMain, /SparkStackForge 1\.1\.4/);
  assert.match(nginxMain, /app\.test/);
  assert.match(nginxMain, /server_tokens off;/);
  assert.ok('scripts/mysql-reset-root.sh' in files);
  assert.ok('scripts/setup-python.sh' in files);
});

test('Python 3.10-3.15 runtime and Yarn/npm metadata are configured cleanly', () => {
  const python = DEFAULT_STACK_STATE.services.find((s) => s.id === 'python');
  assert.ok(python);
  assert.equal(python.version, '3.15.3');
  assert.equal(python.port, 8000);
  assert.deepEqual([...PYTHON_VERSION_OPTIONS], [
    '3.15.3',
    '3.14.11',
    '3.13.18',
    '3.12.16',
    '3.11.18',
    '3.10.22 (EOL)',
  ]);
  assert.deepEqual([...YARN_VERSION_OPTIONS], ['4.19.0', '1.22.22']);
  assert.equal(NPM_VERSION, '11.21.3');
});

test('validatePackageName and validatePasswordStrength block unsafe inputs', () => {
  assert.equal(validatePackageName('axios').valid, true);
  assert.equal(validatePackageName('@types/node').valid, true);
  assert.equal(validatePackageName('axios; rm -rf /').valid, false);
  assert.equal(validatePackageName('UPPERCASE').valid, false);
  assert.equal(validatePackageName('').valid, false);

  assert.equal(validatePasswordStrength('S3cureLocal!Pass').valid, true);
  assert.equal(validatePasswordStrength('short').valid, false);
  assert.equal(validatePasswordStrength('has\nnewline123').valid, false);
});

test('MySQL reset SQL, root recovery script, and SQL/CSV exports are properly escaped', () => {
  const resetSql = generateMysqlResetPasswordSql(
    'root',
    '127.0.0.1',
    "P@ss'word\nDROP TABLE x;",
    'caching_sha2_password'
  );
  assert.match(resetSql, /ALTER USER 'root'@'127\.0\.0\.1' IDENTIFIED WITH caching_sha2_password BY 'P@ss''wordDROP TABLE x;';/);
  assert.match(resetSql, /FLUSH PRIVILEGES;/);

  const recovery = generateMysqlRootRecoveryScript();
  assert.match(recovery, /--skip-grant-tables --skip-networking/);
  assert.match(recovery, /read -rsp/);
  assert.match(recovery, /ALTER USER 'root'@'localhost'/);

  const table = {
    id: 'tbl-sec',
    dbName: 'app_local',
    name: 'notes',
    engine: 'InnoDB' as const,
    columns: [
      { name: 'id', type: 'INT', nullable: false, key: 'PRI' as const },
      { name: 'body', type: 'TEXT', nullable: true },
    ],
    rows: [
      { id: 1, body: '=cmd|"/C calc"!A0' },
      { id: 2, body: "O'Reilly, Inc." },
    ],
  };

  const dumpSql = generateTableExportSql(table);
  assert.match(dumpSql, /CREATE TABLE IF NOT EXISTS `app_local`\.`notes`/);
  assert.match(dumpSql, /'O''Reilly, Inc\.'/);

  const csv = generateTableExportCsv(table);
  assert.match(csv, /"'=cmd\|""\/C calc""!A0"/);
  assert.match(csv, /"O'Reilly, Inc\."/);
});

test('generatePackageManagerCommand and generatePythonVenvScript support npm, Yarn, and Python venv', () => {
  const npmCmd = generatePackageManagerCommand(
    { directory: '/Users/dev/Sites/api', packageManager: 'npm', yarnVersion: '4.19.0' },
    'update',
    'express'
  );
  assert.equal(npmCmd, 'cd "/Users/dev/Sites/api" && npm install express@latest');

  const yarnCmd = generatePackageManagerCommand(
    { directory: '/Users/dev/Sites/web', packageManager: 'yarn', yarnVersion: '4.19.0' },
    'update-all'
  );
  assert.equal(yarnCmd, 'cd "/Users/dev/Sites/web" && yarn up');

  const switchCmd = generatePackageManagerCommand(
    { directory: '/Users/dev/Sites/web', packageManager: 'yarn', yarnVersion: '1.22.22' },
    'switch-yarn'
  );
  assert.match(switchCmd, /corepack prepare yarn@1\.22\.22 --activate && yarn install/);

  const pyScript = generatePythonVenvScript('3.15.3', '/Users/dev/Sites/py-api');
  assert.match(pyScript, /python3\.15/);
  assert.match(pyScript, /-m venv "\/Users\/dev\/Sites\/py-api\/\.venv"/);
});

test('SCRIPT_CATALOG covers AdminLTE, Joomla, WordPress, mainstream PHP frameworks, and phpMyAdmin', () => {
  const ids = new Set(SCRIPT_CATALOG.map((item) => item.id));
  for (const requiredId of [
    'wordpress',
    'joomla',
    'drupal',
    'adminlte',
    'laravel',
    'symfony',
    'codeigniter',
    'cakephp',
    'phpmyadmin',
    'django',
    'fastapi',
    'flask',
  ]) {
    assert.ok(ids.has(requiredId), `Missing catalog template: ${requiredId}`);
  }

  const wp = SCRIPT_CATALOG.find((i) => i.id === 'wordpress');
  assert.ok(wp);
  const wpBash = generateScriptInstallBash(wp, {
    domain: 'blog.test',
    directory: '/Users/dev/Sites/blog',
    dbName: 'blog_local',
    runtimeVersion: '8.6',
  });
  assert.match(wpBash, /CREATE DATABASE IF NOT EXISTS `blog_local`/);
  assert.match(wpBash, /https:\/\/blog\.test/);
});

test('validateGithubRepo accepts valid owner/repo slugs and blocks unsafe inputs', () => {
  assert.equal(validateGithubRepo('sparkstackforge/sparkstackforge').valid, true);
  assert.equal(validateGithubRepo('acme-org/web_stack.mac').valid, true);
  assert.equal(validateGithubRepo('').valid, false);
  assert.equal(validateGithubRepo('just-one-segment').valid, false);
  assert.equal(validateGithubRepo('owner/repo/extra').valid, false);
  assert.equal(validateGithubRepo('owner/../evil').valid, false);
  assert.equal(validateGithubRepo('owner/repo\nrm -rf /').valid, false);
  assert.equal(validateGithubRepo('owner/repo;whoami').valid, false);
});

test('modular runtime services default to native and resolve source-specific config paths', () => {
  assert.deepEqual([...MODULAR_SERVICE_IDS], ['apache', 'nginx', 'php', 'mysql', 'node']);
  for (const id of MODULAR_SERVICE_IDS) {
    const svc = DEFAULT_STACK_STATE.services.find((s) => s.id === id);
    assert.ok(svc, `Missing modular service: ${id}`);
    assert.equal(svc.source, 'native');
  }

  assert.equal(
    resolveServiceConfigPath('nginx', '1.30.9', 'brew'),
    '/opt/homebrew/etc/nginx/nginx.conf'
  );
  assert.equal(
    resolveServiceConfigPath('nginx', '1.30.9', 'github-pkg'),
    '/opt/sparkstackforge/etc/nginx/nginx.conf'
  );
  assert.equal(
    resolveServiceConfigPath('php', '8.4.29', 'github-pkg'),
    '/opt/sparkstackforge/etc/php/8.4/php.ini'
  );
  assert.equal(
    resolveServiceConfigPath('php', '8.6.1', 'brew'),
    '/opt/homebrew/etc/php/8.6/php.ini'
  );
  assert.equal(
    resolveServiceConfigPath('mysql', '8.4.13 LTS', 'native'),
    '/Applications/SparkStackForge.app/Contents/Resources/etc/mysql/my.cnf'
  );
});

test('generateInstallScript handles mixed native, Homebrew, and GitHub PKG sources safely', () => {
  const mixedState = {
    ...DEFAULT_STACK_STATE,
    services: DEFAULT_STACK_STATE.services.map((s) => {
      if (s.id === 'nginx') return { ...s, source: 'brew' as const };
      if (s.id === 'php') return { ...s, source: 'github-pkg' as const };
      if (s.id === 'apache') return { ...s, source: 'native' as const };
      if (s.id === 'mysql') return { ...s, source: 'github-pkg' as const };
      if (s.id === 'node') return { ...s, source: 'brew' as const };
      return s;
    }),
  };

  const script = generateInstallScript(mixedState);
  assert.match(script, /brew install nginx node/);
  assert.match(script, /install_github_pkg "sparkstackforge-php-8\.6\.\*-\*-\$\{ARCH\}\.pkg"/);
  assert.match(script, /install_github_pkg "sparkstackforge-mysql-9\.7\.4-\*-\$\{ARCH\}\.pkg"/);
  assert.match(script, /# Native bundled components: apache/);
  assert.match(script, /trap 'rm -rf "\$\{tmpdir\}"' EXIT/);

  const legacy57Recovery = generateMysqlRootRecoveryScript('5.7.44 (EOL)');
  assert.match(legacy57Recovery, /mysql_native_password/);
  const modern97Recovery = generateMysqlRootRecoveryScript('9.7.4 LTS');
  assert.match(modern97Recovery, /brew services start mysql@9\.7/);
});

test('generateUniversalDmgScript toggles modular .pkg embedding cleanly', () => {
  const withPkgs = generateUniversalDmgScript({
    ...DEFAULT_STACK_STATE.dmgConfig,
    bundleModularPkgs: true,
  });
  assert.match(withPkgs, /Contents\/Resources\/packages/);
  assert.match(withPkgs, /MANIFEST\.sha256/);

  const withoutPkgs = generateUniversalDmgScript({
    ...DEFAULT_STACK_STATE.dmgConfig,
    bundleModularPkgs: false,
  });
  assert.doesNotMatch(withoutPkgs, /Contents\/Resources\/packages/);
});

test('all 6 GitHub Actions workflow generators enforce macOS 15, least privilege, and safe inputs', () => {
  const workflows = {
    dmg: generateGitHubWorkflow(DEFAULT_STACK_STATE.dmgConfig),
    apache: generateApachePkgWorkflow(DEFAULT_STACK_STATE.dmgConfig),
    nginx: generateNginxPkgWorkflow(DEFAULT_STACK_STATE.dmgConfig),
    php: generatePhpPkgWorkflow(DEFAULT_STACK_STATE.dmgConfig),
    mysql: generateMysqlPkgWorkflow(DEFAULT_STACK_STATE.dmgConfig),
    node: generateNodePkgWorkflow(DEFAULT_STACK_STATE.dmgConfig),
  };

  for (const [name, yml] of Object.entries(workflows)) {
    assert.match(yml, /permissions:\n  contents: read/, `${name} missing least-privilege permissions`);
    assert.match(yml, /macos-15/, `${name} must use active macos-15 runner`);
    assert.doesNotMatch(yml, /macos-14/, `${name} must not reference deprecated macos-14 runner`);
    const lines = yml.split('\n');
    let runIndent: number | null = null;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const indent = line.search(/\S/);
      if (runIndent !== null && indent <= runIndent && !/^(run:)/.test(trimmed)) {
        runIndent = null;
      }
      const runMatch = /^(\s*)run:\s*(.*)$/.exec(line);
      if (runMatch) {
        const inline = runMatch[2];
        assert.doesNotMatch(
          inline,
          /\$\{\{\s*inputs\./,
          `${name} must not interpolate inputs directly inside run:`
        );
        runIndent = inline.startsWith('|') || inline.startsWith('>') ? runMatch[1].length : null;
        continue;
      }
      if (runIndent !== null) {
        assert.doesNotMatch(
          line,
          /\$\{\{\s*inputs\./,
          `${name} must not interpolate inputs directly inside run: block`
        );
      }
    }
  }

  for (const pkgName of ['apache', 'nginx', 'php', 'mysql', 'node'] as const) {
    assert.match(workflows[pkgName], /workflow_call:/, `${pkgName} must support workflow_call`);
    assert.match(workflows[pkgName], /macos-15-intel/, `${pkgName} must build x86_64 on macos-15-intel`);
  }

  for (const branch of ['8.6', '8.5', '8.4', '8.3', '8.2', '8.1']) {
    assert.match(workflows.php, new RegExp(`"branch": "${branch}"`));
  }
  assert.match(workflows.php, /fromJSON\(needs\.prepare\.outputs\.php_matrix\)/);
  assert.doesNotMatch(workflows.php, /if:.*matrix\.php\.branch/);

  for (const major of ['26', '24', '22', '20']) {
    assert.match(workflows.node, new RegExp(`"major": "${major}"`));
  }
  assert.match(workflows.node, /fromJSON\(needs\.prepare\.outputs\.node_matrix\)/);
  assert.doesNotMatch(workflows.node, /if:.*matrix\.node\.major/);

  const verifyScript = generateVerifyStagePkgsScript();
  assert.match(verifyScript, /set -euo pipefail/);
  assert.match(verifyScript, /if \[\[ ! -d "\$\{RAW_DIR\}" \]\]/);
  assert.match(verifyScript, /MANIFEST\.sha256/);

  const allWorkflows = {
    ...workflows,
    ciLint: generateCiLintWorkflow(),
    ciSecurity: generateCiSecurityWorkflow(),
  };
  for (const [name, yml] of Object.entries(allWorkflows)) {
    assert.doesNotMatch(yml, /actions\/checkout@v[1-6]\b/, `${name} must use checkout@v7`);
    assert.doesNotMatch(yml, /actions\/upload-artifact@v[1-6]\b/, `${name} must use upload-artifact@v7`);
    assert.doesNotMatch(yml, /actions\/download-artifact@v[1-7]\b/, `${name} must use download-artifact@v8`);
    assert.doesNotMatch(yml, /softprops\/action-gh-release@v[1-2]\b/, `${name} must use action-gh-release@v3`);
    assert.doesNotMatch(yml, /github\/codeql-action\/(init|analyze)@v[1-3]\b/, `${name} must use codeql-action@v4`);
  }

  assert.match(workflows.mysql, /mysql@9\.7/);
  assert.match(workflows.mysql, /mysql@8\.4/);
  assert.match(workflows.mysql, /mysql@8\.0/);
  assert.match(allWorkflows.ciLint, /oxsecurity\/megalinter@v10/);
  assert.match(allWorkflows.ciLint, /megalinter-ci_light:v10/);
  assert.match(allWorkflows.ciLint, /ACTIONLINT_VERSION: "1\.7\.12"/);
  assert.match(allWorkflows.ciSecurity, /zizmorcore\/zizmor-action@v0\.9\.0/);
  assert.match(allWorkflows.ciSecurity, /gitleaks\/gitleaks-action@v3/);
  assert.match(allWorkflows.ciSecurity, /github\/codeql-action\/init@v4/);
  assert.match(allWorkflows.ciSecurity, /actions\/dependency-review-action@v5/);

  const megaCfg = generateMegaLinterConfig();
  assert.match(megaCfg, /- JAVA/);
  assert.match(megaCfg, /- CPP/);
  assert.match(megaCfg, /ACTION_ACTIONLINT/);
});

test('generateAllBundleFiles exports all 8 workflows, MegaLinter config, verify script, and source-aware LaunchAgents', () => {
  const mixedState = {
    ...DEFAULT_STACK_STATE,
    services: DEFAULT_STACK_STATE.services.map((s) => {
      if (s.id === 'nginx') return { ...s, source: 'github-pkg' as const };
      if (s.id === 'mysql') return { ...s, source: 'brew' as const };
      return s;
    }),
  };

  const files = generateAllBundleFiles(mixedState);
  for (const expectedPath of [
    '.mega-linter.yml',
    '.github/workflows/build-macos-dmg.yml',
    '.github/workflows/build-pkg-apache.yml',
    '.github/workflows/build-pkg-nginx.yml',
    '.github/workflows/build-pkg-php.yml',
    '.github/workflows/build-pkg-mysql.yml',
    '.github/workflows/build-pkg-nodejs.yml',
    '.github/workflows/ci-lint.yml',
    '.github/workflows/ci-security.yml',
    'scripts/verify-and-stage-pkgs.sh',
  ]) {
    assert.ok(expectedPath in files, `Missing bundle file: ${expectedPath}`);
  }

  assert.match(
    files['launchd/com.sparkstackforge.macos.nginx.plist'],
    /\/opt\/sparkstackforge\/nginx-1\.30\.9\/sbin\/nginx/
  );
  assert.match(
    files['launchd/com.sparkstackforge.macos.mysql.plist'],
    /\/opt\/homebrew\/opt\/mysql@9\.7\/bin\/mysqld_safe/
  );
});
