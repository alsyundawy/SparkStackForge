# Changelog

## 1.1.4 (2026-12-19)
### Branding & Runtime Stack
- Renamed the project to **SparkStackForge** across UI branding, `package.json`, HTML SEO/OpenGraph/Twitter/JSON-LD metadata, bundle IDs (`com.sparkstackforge.macos`), generated configs, LaunchAgents, and documentation.
- Updated **Node.js LTS 20–26** catalog to verified December 2026 releases: `26.15.1 LTS` (Active LTS, CVE-2026-143945 patched), `24.24.0 LTS` (Maintenance LTS, CVE-2026-143884 patched), `22.24.0 LTS` (Maintenance LTS, TLS/`undici` security release), and `20.20.2 (EOL)` (legacy compatibility only, highlighted in amber).
- Updated **Apache HTTP Server** to `2.4.72` (fallback `2.4.66`).
- Updated **Nginx** to `1.30.9` stable (with `1.31.11` mainline and `1.28.4` options).
- Added full **PHP 8.1–8.6** support (`8.6.1`, `8.5.14`, `8.4.29`, `8.3.38`, `8.2.37`, `8.1.34`) in both service switcher and Virtual Host editor.
- Upgraded **MySQL** catalog to **5.7–9.7** (`9.7.4 LTS` default, `9.7.2 LTS`, `8.4.13 LTS`, `8.0.46 (EOL)`, `5.7.44 (EOL)`) with `localStorage` migration, Homebrew formula auto-selection (`mysql@9.7`, `mysql@8.4`, `mysql@8.0`), and version-aware `scripts/mysql-reset-root.sh` (`mysql_native_password` for legacy 5.7.44).
- Enforced **macOS 12+ compliant 397-day TLS leaf certificate validity** (Apple HT211025) along with `subjectKeyIdentifier`, `authorityKeyIdentifier`, `extendedKeyUsage = serverAuth`, and `openssl@3` auto-detection.
- Added **Python 3.10–3.15** as a managed runtime service (`3.15.3`, `3.14.11`, `3.13.18`, `3.12.16`, `3.11.18`, `3.10.22 (EOL)`) with virtualenv setup script (`scripts/setup-python.sh`).
- Added **MySQL Password Reset & Root Recovery** (`Users & Reset` tab) with `crypto.getRandomValues` password generation, ephemeral `ALTER USER` SQL (never persisted to `localStorage`), and `scripts/mysql-reset-root.sh`.
- Added native phpMyAdmin-style **MySQL Data Explorer GUI** (`Data Explorer` tab) supporting database/table browsing, Create Table, row Insert/Edit/Delete, Structure & Add Column, SQL/CSV export (with CSV formula-injection guard), and safe client-side SQL console (`SHOW TABLES`, `DESCRIBE`, `SELECT`).
- Added **npm `11.21.3` / Yarn (`4.19.0` | `1.22.22`) package switcher & updater** inside `Node.js Apps` with outdated package highlights, Update / Update all, validated Add package modal, and CLI command previews.
- Added **Apps & Frameworks** catalog (21 templates) covering **WordPress 7.2**, **Joomla 6.2.2**, **Drupal 12.0.1**, **Moodle 5.3.2**, **OpenCart 4.1.0.4**, **PrestaShop**, **AdminLTE 4.10.5**, **Laravel 13.47.0**, **Symfony 8.2.2**, **CodeIgniter 4.7.7**, **CakePHP 5.4.5**, **Yii 2.0**, **Slim 4**, **Laminas/Mezzio 3**, **Phalcon 5**, **FlightPHP 3**, **phpMyAdmin 5.2.3**, **Django**, **FastAPI**, **Flask**, and **Next.js Starter**, auto-provisioning vhost, DNS `A` record, optional MySQL DB, and sanitized bash install script.
- Added **modular runtime source selection** (`native`, `brew`, or `github-pkg`) for **Apache**, **Nginx**, **PHP (8.1–8.6)**, **MySQL (5.7–9.7)**, and **Node.js (LTS 20–26)** with automatic config path and LaunchAgent binary resolution, plus modular `install-stack.sh` supporting bundled `.pkg` installs and `gh release download` fallback with SHA-256 verification.
- Upgraded all **8 GitHub Actions workflows** to latest December 2026 Node 24+ majors (`actions/checkout@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`, `actions/setup-node@v7`, `softprops/action-gh-release@v3`, `github/codeql-action/*@v4`, `gitleaks/gitleaks-action@v3`, `actions/dependency-review-action@v5`, `oxsecurity/megalinter@v10`, `zizmorcore/zizmor-action@v0.9.0`) on active `macos-15` / `macos-15-intel` and `ubuntu-latest` runners.
- Added **`.mega-linter.yml`** (lean `ci_light` configuration excluding heavy Java/C++/Rust/Go linters), **`.github/workflows/ci-lint.yml`** (TypeScript, unit tests, production build, SHA-256 verified `actionlint v1.7.12`, **MegaLinter v10**), and **`.github/workflows/ci-security.yml`** (**zizmor**, **Gitleaks v3**, **CodeQL v4**, **Dependency Review v5**), with preview tabs and ZIP export in `Universal DMG`.
- Added backward-compatible `localStorage` migration for existing saved workspaces missing `python`, `service.source`, `dmgConfig.bundleModularPkgs`/`githubRepo`, `nodeApps[].packageManager`/`packages`, `mysqlTables`, `installedScripts`, or older MySQL strings (`8.4.12 LTS` / `8.0.45` / `5.7`).
- Added **Telemetry & diagnostics** view (`src/components/TelemetryView.tsx`, `src/utils/telemetry.ts`) with runtime memory allocation SVG bars, session trend sparkline (opt-in 3s auto-sample with clean teardown), sorted port allocation map, HTTPS/HTTP2/DNS/SSL coverage meters, MySQL storage & auth audit, outdated Node.js package list, live browser Performance/Web Vitals (`TTFB`, `FCP`, `DOM Interactive`, `Load Event`), JS heap & `localStorage` usage, actionable advisories, searchable/filterable unified log stream, and secret-redacted JSON snapshot export.
- Synchronized release version `1.1.4` across `package.json`, app defaults, sidebar footer, HTML JSON-LD, generated `CHANGELOG.md`, `README.md`, `DOCNOTE.md`, and `DEPLOYMENT.md`.

### Bug Fixes, Security & Quality Hardening
- Fixed duplicate PID assignment in `handleStartAll()` by allocating unique monotonic PIDs per newly started service.
- Added `React.lazy` + `Suspense` route-level code splitting for secondary views (including `TelemetryView`, `MysqlView`, `DmgBuilderView`) to keep initial bundle execution fast while keeping `OverviewView` eager for instant first paint.
- Added secret-redaction checks in `buildTelemetryReportJson()` so exported telemetry snapshots never expose sensitive environment variable values.
- Fixed SSL port conflict resolution button in `OverviewView` so clicking "Edit conflicting port" strips the `-ssl` suffix and targets the owning service row correctly.
- Widened the service version selector from `w-32` to `w-36` so full Node.js LTS 20–26 labels (`20.20.2 (EOL)`, `24.24.0 LTS`) display cleanly without truncation.
- Added seamless `localStorage` migration from legacy `stackforge-state-v1` / `stackforge-theme` keys to `sparkstackforge-state-v1` / `sparkstackforge-theme`, preserving user hosts, DNS records, and databases while migrating default branding and older Node.js LTS strings (`24.13.0 LTS` → `24.24.0 LTS`, `22.22.0 LTS` → `22.24.0 LTS`).
- Sanitized the live Nginx reverse proxy preview snippet in `NodeAppsView` against control characters and quote/semicolon injection.
- Added config/directive/newline sanitization across Nginx, Apache, PHP, MySQL, `dnsmasq`, and OpenSSL generators, plus XML escaping in `launchd/*.plist` and strict filename sanitization for downloads and ZIP archives.
- Blocked parent directory traversal (`..`) and control characters in path, domain, and DNS validators.
- Hardened generated `nginx.conf` (`server_tokens off;`), `httpd.conf` (`ServerTokens Prod`, `ServerSignature Off`, `SSLProtocol -all +TLSv1.2 +TLSv1.3`), and `php.ini` (`expose_php = Off`).
- Replaced static database password placeholder with explicit `REPLACE_WITH_LOCAL_PASSWORD` marker, switched SSL serial generation to `crypto.getRandomValues`, and used a deterministic monotonic PID counter.
- Hardened MySQL user host validation (blocking quotes, whitespace, semicolons, control characters, and duplicate `username@host` accounts) and cleared password inputs immediately after generating reset SQL and on modal close.
- Fixed stale selected database state in `MysqlDataExplorer` so deleting the active database cleanly falls back to the first remaining database and clears stale query output.
- Validated optional local domains in `NodeAppsView` and cleared stale CLI previews when switching selected apps; validated every Subject Alternative Name (SAN) entry in `SslView`; added an empty-search state with a **Clear filters** action in `AppsCatalogView`.

### SEO & Documentation
- Updated `<title>`, `<meta name="description">`, OpenGraph, Twitter Card, `theme-color`, `robots`, canonical URL resolution, and Schema.org `WebApplication` JSON-LD for **SparkStackForge 1.1.4** (including Python 3.10–3.15, Yarn/npm, MySQL Data Explorer & password reset, and Apps & Frameworks installers).
- Updated the Universal DMG Builder subtitle and rebuilt `README.md`, `DEPLOYMENT.md`, `DOCNOTE.md`, and `CHANGELOG.md` at version `1.1.4`.

## 1.0.0 (2026-12-19)
- Initial release of SparkStackForge unified local web stack manager and Universal DMG builder.
