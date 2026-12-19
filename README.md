# SparkStackForge 1.1.4 — Local Web Stack for macOS 12+ (Universal DMG)

Unified workbench for configuring and packaging **Apache 2.4.72**, **Nginx 1.30.9 (stable)**, **PHP 8.1–8.6**, **Node.js LTS 20–26**, **Python 3.10–3.15**, **MySQL 8.4.13 LTS**, **Yarn 4.19.0 / npm 11.21.3**, **DNS (dnsmasq)**, **macOS-compatible Local SSL CA**, and **Virtual Hosts** targeting **macOS 12.0 Monterey or later** (`arm64` + `x86_64` Universal `.dmg`).

## Verified Runtime Catalog (v1.1.4 · December 2026)
- **Apache HTTP Server**: `2.4.72` (latest GA, HTTP/2 patched) · `2.4.66`
- **Nginx**: `1.30.9` (latest stable) · `1.31.11` (mainline) · `1.28.4`
- **PHP-FPM**: `8.6.1`, `8.5.14`, `8.4.29`, `8.3.38`, `8.2.37`, `8.1.34` (all branches 8.1–8.6)
- **Node.js LTS (20–26)**:
  - `26.15.1 LTS` (*Lithium* — Active LTS, Dec 17 2026, patches CVE-2026-143945)
  - `24.24.0 LTS` (*Krypton* — Maintenance LTS, Dec 9 2026, patches CVE-2026-143884)
  - `22.24.0 LTS` (*Jod* — Maintenance LTS, Dec 9 2026 TLS/`undici` security update)
  - `20.20.2 (EOL)` (*Iron* — End-of-Life Apr 30 2026, legacy compatibility only)
- **Python (3.10–3.15)**: `3.15.3` (current stable), `3.14.11`, `3.13.18`, `3.12.16`, `3.11.18`, `3.10.22 (EOL)`
- **Package Managers**: `npm 11.21.3` · `Yarn 4.19.0` (Corepack) / `1.22.22` (Classic)
- **MySQL**: `8.4.13 LTS`, `8.4.12 LTS`, `8.0.45`
- **SSL / Local CA**: ECDSA P-256 / RSA 2048 & 4096 with **397-day leaf certificate lifetime** (macOS 12+ / Apple HT211025 compliant), `subjectKeyIdentifier`, `authorityKeyIdentifier`, `extendedKeyUsage = serverAuth`, and `chmod 600` private keys.
- **DNS Resolver**: `dnsmasq` 2.90 wildcard `.test` + `/etc/resolver/<tld>` setup.

## Key Capabilities
- **Service Control**: Start, stop, restart, switch versions (including Python 3.10–3.15), edit ports with live conflict detection (including HTTPS/SSL port collisions), toggle auto-start, and view per-service logs.
- **MySQL Data Explorer & Password Reset**: Native phpMyAdmin-style GUI to browse/insert/edit/delete rows, manage tables and columns, export SQL/CSV (with CSV formula-injection neutralization), and run safe client-side SQL previews (`SHOW TABLES`, `DESCRIBE`, `SELECT`). Reset any user or `root` password with `crypto.getRandomValues` generation, ephemeral `ALTER USER` SQL, and a macOS `scripts/mysql-reset-root.sh` recovery script (plaintext passwords are never saved to `localStorage`).
- **Apps & Frameworks Catalog (21 Templates)**: 1-click workspace provisioning for **WordPress 7.2**, **Joomla 6.2.2**, **Drupal 12.0.1**, **Moodle 5.3.2**, **OpenCart 4.1.0.4**, **PrestaShop**, **AdminLTE 4.10.5**, **Laravel 13.47.0**, **Symfony 8.2.2**, **CodeIgniter 4.7.7**, **CakePHP 5.4.5**, **Yii 2.0**, **Slim 4**, **Laminas/Mezzio 3**, **Phalcon 5**, **FlightPHP 3**, **phpMyAdmin 5.2.3**, **Django**, **FastAPI**, **Flask**, and **Next.js Starter** — automatically wiring Virtual Host, DNS `A` record, optional MySQL database, and sanitized bash installer script.
- **Node.js Multi-LTS & npm/Yarn Updater**: Register and control Express, Next.js, Fastify, Vite, and NestJS apps across Node.js 20–26, switch between `npm` and `Yarn` (`4.19.0` / `1.22.22`), update outdated packages individually or all at once, add validated packages, and copy generated CLI commands.
- **Virtual Hosts**: Full CRUD for Nginx, Apache, and reverse proxies with instant config generation and optional automatic DNS `A` record creation.
- **Security Hardening**: Newline/directive/shell/XML sanitization across every generated config, reverse proxy snippet, installer script, and LaunchAgent; path traversal guards; strict package/password validation; CSV formula-injection escaping; `crypto.getRandomValues` certificate serials and passwords; and no plaintext stored credentials.
- **Universal DMG Builder**: Browser ZIP export (`jszip`) bundling `Package.swift`, a minimal SwiftUI app shell, `build-universal-dmg.sh` (`arm64` + `x86_64`, `-mmacosx-version-min=12.0`, `lipo`, `codesign`, `hdiutil`, optional `notarytool`), `scripts/mysql-reset-root.sh`, `scripts/setup-python.sh`, installed app scripts, LaunchAgents, and a GitHub Actions `macos-14` workflow.

## Verification Commands
```bash
npm run lint
npm run build
bun audit
npx --yes tsx --test src/utils/stackGenerators.test.ts
```

See [DEPLOYMENT.md](./DEPLOYMENT.md), [DOCNOTE.md](./DOCNOTE.md), and [CHANGELOG.md](./CHANGELOG.md) for deployment, architecture, and release details.
