import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STACK_STATE } from '../data/defaults';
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
  generateAllBundleFiles,
  generateApacheVhostConfig,
  generateDnsmasqConfig,
  generateMysqlInitSql,
  generateNginxMainConfig,
  generateNginxVhostConfig,
  generateOpenSslSanConfig,
  generateUniversalDmgScript,
} from './stackGenerators';

test('validateDomain enforces proper format and wildcard rules', () => {
  assert.equal(validateDomain('shop.test').valid, true);
  assert.equal(validateDomain('*.test', true).valid, true);
  assert.equal(validateDomain('*.test', false).valid, false);
  assert.equal(validateDomain('invalid domain').valid, false);
  assert.equal(validateDomain('').valid, false);
});

test('validatePort checks bounds cleanly', () => {
  assert.equal(validatePort(80).valid, true);
  assert.equal(validatePort(443).valid, true);
  assert.equal(validatePort(65535).valid, true);
  assert.equal(validatePort(0).valid, false);
  assert.equal(validatePort(70000).valid, false);
});

test('validateAbsolutePath rejects relative or unsafe paths', () => {
  assert.equal(validateAbsolutePath('/Users/dev/Sites/app').valid, true);
  assert.equal(validateAbsolutePath('Sites/app').valid, false);
  assert.equal(validateAbsolutePath('/Users/dev/$(rm)').valid, false);
});

test('validateDnsValue validates A, AAAA, CNAME, and MX records', () => {
  assert.equal(validateDnsValue('A', '127.0.0.1').valid, true);
  assert.equal(validateDnsValue('A', '999.0.0.1').valid, false);
  assert.equal(validateDnsValue('AAAA', '::1').valid, true);
  assert.equal(validateDnsValue('CNAME', 'app.test').valid, true);
  assert.equal(validateDnsValue('MX', '10 mail.test').valid, true);
});

test('validateDbIdentifier and validateBundleId enforce naming conventions', () => {
  assert.equal(validateDbIdentifier('app_local_2').valid, true);
  assert.equal(validateDbIdentifier('123bad').valid, false);
  assert.equal(validateBundleId('com.stackforge.macos').valid, true);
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

test('generateNginxVhostConfig supports PHP-FPM, reverse proxy, and SSL', () => {
  const phpVhost = DEFAULT_STACK_STATE.vhosts[0];
  const nginxPhp = generateNginxVhostConfig(phpVhost, '/ssl');
  assert.match(nginxPhp, /server_name app\.test www\.app\.test;/);
  assert.match(nginxPhp, /fastcgi_pass 127\.0\.0\.1:9000;/);
  assert.match(nginxPhp, /listen 443 ssl http2;/);

  const proxyVhost = DEFAULT_STACK_STATE.vhosts[2];
  const nginxProxy = generateNginxVhostConfig(proxyVhost, '/ssl');
  assert.match(nginxProxy, /proxy_pass http:\/\/127\.0\.0\.1:3001;/);
});

test('generateApacheVhostConfig generates both HTTP and SSL blocks', () => {
  const apacheVhost = DEFAULT_STACK_STATE.vhosts[1];
  const conf = generateApacheVhostConfig(apacheVhost, '/ssl');
  assert.match(conf, /<VirtualHost \*:8080>/);
  assert.match(conf, /<VirtualHost \*:8443>/);
  assert.match(conf, /ServerName portal\.test/);
});

test('generateDnsmasqConfig and generateOpenSslSanConfig produce valid output', () => {
  const dnsConf = generateDnsmasqConfig(DEFAULT_STACK_STATE);
  assert.match(dnsConf, /address=\/\.test\/127\.0\.0\.1/);
  assert.match(dnsConf, /cname=www\.app\.test,app\.test/);

  const sanConf = generateOpenSslSanConfig(DEFAULT_STACK_STATE.certificates[0]);
  assert.match(sanConf, /CN = app\.test/);
  assert.match(sanConf, /DNS\.1 = app\.test/);
});

test('generateMysqlInitSql creates databases and escapes grants', () => {
  const sql = generateMysqlInitSql(
    DEFAULT_STACK_STATE.databases,
    DEFAULT_STACK_STATE.mysqlUsers
  );
  assert.match(sql, /CREATE DATABASE IF NOT EXISTS `app_local`/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE/);
  assert.match(sql, /FLUSH PRIVILEGES;/);
});

test('generateUniversalDmgScript targets macOS 12+ universal binary and lipo', () => {
  const script = generateUniversalDmgScript(DEFAULT_STACK_STATE.dmgConfig);
  assert.match(script, /--arch arm64 --arch x86_64/);
  assert.match(script, /-mmacosx-version-min=12\.0/);
  assert.match(script, /lipo -info/);
  assert.match(script, /hdiutil create/);
});

test('generateAllBundleFiles includes core stack configs and DMG pipeline files', () => {
  const files = generateAllBundleFiles(DEFAULT_STACK_STATE);
  assert.ok('Package.swift' in files);
  assert.ok('build-universal-dmg.sh' in files);
  assert.ok('.github/workflows/build-macos-dmg.yml' in files);
  assert.ok('configs/nginx.conf' in files);
  assert.ok('configs/httpd.conf' in files);
  assert.ok('configs/dnsmasq.conf' in files);
  assert.ok('configs/init-mysql.sql' in files);
  const nginxMain = generateNginxMainConfig(DEFAULT_STACK_STATE);
  assert.match(nginxMain, /app\.test/);
});
