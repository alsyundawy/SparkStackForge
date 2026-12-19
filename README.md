# SparkStackForge 1.1.4 — Local Web Stack for macOS 12+ (Universal DMG)

Unified workbench for configuring and packaging **Apache 2.4.72**, **Nginx 1.30.9 (stable)**, **PHP 8.1–8.6**, **Node.js LTS 20–26**, **Python 3.10–3.15**, **MySQL 5.7–9.7 (`9.7.4 LTS` default & `8.4.13 LTS`)**, **Yarn 4.19.0 / npm 11.21.3**, **DNS (dnsmasq)**, **macOS-compatible Local SSL CA**, and **Virtual Hosts** targeting **macOS 12.0 Monterey or later** (`arm64` + `x86_64` Universal `.dmg`).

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
- **MySQL (5.7–9.7)**:
  - `9.7.4 LTS` (latest LTS, Oct 2026, active Premier Support — default)
  - `9.7.2 LTS` (previous 9.7 LTS maintenance release, Jul 2026)
  - `8.4.13 LTS` (active LTS bridge branch)
  - `8.0.46 (EOL)` (final 8.0 release, Apr 2026 — legacy only)
  - `5.7.44 (EOL)` (final 5.7 release, Oct 2023 — legacy archive only, removed from Homebrew core)
- **SSL / Local CA**: ECDSA P-256 / RSA 2048 & 4096 with **397-day leaf certificate lifetime** (macOS 12+ / Apple HT211025 compliant), `subjectKeyIdentifier`, `authorityKeyIdentifier`, `extendedKeyUsage = serverAuth`, and `chmod 600` private keys.
- **DNS Resolver**: `dnsmasq` 2.90 wildcard `.test` + `/etc/resolver/<tld>` setup.

## Key Capabilities
- **Telemetry & Diagnostics**: Consolidated workbench telemetry covering service memory allocation (inline SVG bars), session trend sparkline (opt-in 3s auto-sample with clean teardown), sorted port allocation map, HTTPS/HTTP2/DNS/SSL coverage, MySQL storage & auth plugin audit, outdated Node.js packages, live browser Performance/Web Vitals (`TTFB`, `FCP`, `DOM Interactive`, `Load`), Chromium JS heap & `localStorage` footprint, diagnostic advisories, unified searchable/filterable log stream, and secret-redacted JSON snapshot export.
- **Modular Runtime Sources**: Independently switch **Apache**, **Nginx**, **PHP (8.1–8.6)**, **MySQL**, and **Node.js (LTS 20–26)** between **`native`** (bundled inside the app), **`brew`** (Homebrew), or **`github-pkg`** (pre-built `.pkg` installers from GitHub Releases/Actions), with automatic config and LaunchAgent binary path syncing.
- **Service Control**: Start, stop, restart, switch versions (including Python 3.10–3.15), edit ports with live conflict detection (including HTTPS/SSL port collisions), toggle auto-start, and view per-service logs.
- **MySQL Data Explorer & Password Reset**: Native phpMyAdmin-style GUI to browse/insert/edit/delete rows, manage tables and columns, export SQL/CSV (with CSV formula-injection neutralization), and run safe client-side SQL previews (`SHOW TABLES`, `DESCRIBE`, `SELECT`). Reset any user or `root` password with `crypto.getRandomValues` generation, ephemeral `ALTER USER` SQL, and a macOS `scripts/mysql-reset-root.sh` recovery script (plaintext passwords are never saved to `localStorage`).
- **Apps & Frameworks Catalog (21 Templates)**: 1-click workspace provisioning for **WordPress 7.2**, **Joomla 6.2.2**, **Drupal 12.0.1**, **Moodle 5.3.2**, **OpenCart 4.1.0.4**, **PrestaShop**, **AdminLTE 4.10.5**, **Laravel 13.47.0**, **Symfony 8.2.2**, **CodeIgniter 4.7.7**, **CakePHP 5.4.5**, **Yii 2.0**, **Slim 4**, **Laminas/Mezzio 3**, **Phalcon 5**, **FlightPHP 3**, **phpMyAdmin 5.2.3**, **Django**, **FastAPI**, **Flask**, and **Next.js Starter** — automatically wiring Virtual Host, DNS `A` record, optional MySQL database, and sanitized bash installer script.
- **Node.js Multi-LTS & npm/Yarn Updater**: Register and control Express, Next.js, Fastify, Vite, and NestJS apps across Node.js 20–26, switch between `npm` and `Yarn` (`4.19.0` / `1.22.22`), update outdated packages individually or all at once, add validated packages, and copy generated CLI commands.
- **Virtual Hosts**: Full CRUD for Nginx, Apache, and reverse proxies with instant config generation and optional automatic DNS `A` record creation.
- **Security Hardening**: Newline/directive/shell/XML sanitization across every generated config, reverse proxy snippet, installer script, and LaunchAgent; path traversal guards; strict package/password/GitHub `owner/repo` validation; CSV formula-injection escaping; `crypto.getRandomValues` certificate serials and passwords; SHA-256 verification for modular `.pkg` assets; and no plaintext stored credentials.
- **Universal DMG & Modular PKG CI Builder**: Browser ZIP export (`jszip`) bundling `Package.swift`, a minimal SwiftUI app shell, `build-universal-dmg.sh` (`arm64` + `x86_64`, `-mmacosx-version-min=12.0`, `lipo`, `codesign`, `hdiutil`, optional `notarytool`, optional embedded `packages/*.pkg`), `scripts/verify-and-stage-pkgs.sh`, `scripts/mysql-reset-root.sh`, `scripts/setup-python.sh`, installed app scripts, source-aware LaunchAgents, `.mega-linter.yml`, and **8 GitHub Actions workflows** pinned to latest December 2026 Node 24+ majors (`actions/checkout@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`, `actions/setup-node@v7`, `softprops/action-gh-release@v3`):
  - `.github/workflows/build-macos-dmg.yml` (Universal DMG runner embedding pre-built modular `.pkg` files on `macos-15`)
  - `.github/workflows/build-pkg-apache.yml` (Apache 2.4.72 / 2.4.66 on `macos-15` / `macos-15-intel`)
  - `.github/workflows/build-pkg-nginx.yml` (Nginx 1.30.9 / 1.31.11 / 1.28.4 on `macos-15` / `macos-15-intel`)
  - `.github/workflows/build-pkg-php.yml` (PHP 8.1–8.6 matrix with `prepare` job)
  - `.github/workflows/build-pkg-mysql.yml` (MySQL 5.7–9.7: `mysql@9.7` LTS default, `mysql@8.4` LTS, `mysql@8.0` EOL)
  - `.github/workflows/build-pkg-nodejs.yml` (Node.js LTS 20–26 matrix with `prepare` job & `SHASUMS256.txt`)
  - `.github/workflows/ci-lint.yml` (TypeScript check, unit tests, production build, `actionlint v1.7.12`, and lightweight **MegaLinter v10** `ci_light` excluding Java/C++)
  - `.github/workflows/ci-security.yml` (**zizmor** `v0.9.0`, **Gitleaks v3**, **CodeQL v4**, and **Dependency Review v5**)

## Verification Commands
```bash
npm run lint
npm run build
bun audit
npx --yes tsx --test src/utils/stackGenerators.test.ts src/utils/telemetry.test.ts
```

See [DEPLOYMENT.md](./DEPLOYMENT.md), [DOCNOTE.md](./DOCNOTE.md), and [CHANGELOG.md](./CHANGELOG.md) for deployment, architecture, and release details.
