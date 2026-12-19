import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_NAME,
  APP_VERSION,
  DEFAULT_STACK_STATE,
  NODE_LTS_OPTIONS,
  PHP_MAJOR_MINOR_OPTIONS,
} from '../data/defaults';
import {
  detectPortConflicts,
  validateAbsolutePath,
  validateBundleId,
  validateDbIdentifier,
  validateDnsValue,
  validateDomain,
  validatePort,
} from './validation';
import {
  MACOS_MAX_LEAF_CERT_DAYS,
  generateAllBundleFiles,
  generateApacheVhostConfig,
  generateDnsmasqConfig,
  generateLaunchdPlist,
  generateMysqlInitSql,
  generateNginxMainConfig,
  generateNginxVhostConfig,
  generateOpenSslSanConfig,
  generateSslScript,
  generateUniversalDmgScript,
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
  assert.equal(mysql?.version, '8.4.13 LTS');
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
});
