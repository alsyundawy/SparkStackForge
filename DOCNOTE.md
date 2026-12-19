# Documentation Notes — SparkStackForge 1.1.4

## Module Map
- `src/types/stack.ts`: Domain schema for services (including `python` and `RuntimeSource`: `'native' | 'brew' | 'github-pkg'`, `MODULAR_SERVICE_IDS`), virtual hosts, DNS records, SSL certificates, Node.js apps (with `packageManager`, `yarnVersion`, `packages`), MySQL databases/tables/columns/users, installed scripts, and DMG build settings (`bundleModularPkgs`, `githubRepo`).
- `src/data/defaults.ts`: Unified `APP_NAME = 'SparkStackForge'`, `APP_VERSION = '1.1.4'`, `STORAGE_KEY` / `LEGACY_STORAGE_KEY`, `RUNTIME_SOURCE_OPTIONS`, `resolveServiceConfigPath()`, `PHP_MAJOR_MINOR_OPTIONS` (8.1–8.6), `NODE_LTS_OPTIONS` (26/24/22/20 LTS), `PYTHON_VERSION_OPTIONS` (3.10–3.15), `MYSQL_VERSION_OPTIONS` (`9.7.4 LTS`, `9.7.2 LTS`, `8.4.13 LTS`, `8.0.46 (EOL)`, `5.7.44 (EOL)`), `MYSQL_LEGACY_VERSION_MAP`, `YARN_VERSION_OPTIONS` (`4.19.0`, `1.22.22`), `NPM_VERSION` (`11.21.3`), and starter MySQL table datasets.
- `src/data/scriptCatalog.ts`: 21 verified open-source CMS, admin UI, e-commerce, database tool, PHP, Python, and Node.js starter templates (WordPress, Joomla, Drupal, Moodle, OpenCart, PrestaShop, AdminLTE, Laravel, Symfony, CodeIgniter, CakePHP, Yii, Slim, Laminas, Phalcon, FlightPHP, phpMyAdmin, Django, FastAPI, Flask, Next.js).
- `src/utils/validation.ts`: Pure validators (domain/wildcard, port bounds, absolute path with traversal guard, DNS records with newline guard, SQL identifier, bundle ID, GitHub `owner/repo` slug, npm/Yarn package name, password strength) and port conflict detector.
- `src/utils/stackGenerators.ts`: Pure sanitized config generators (`nginx.conf`, `httpd.conf`, `php.ini`, `my.cnf`, `init-mysql.sql`, password reset SQL, version-aware `mysql-reset-root.sh`, SQL/CSV table exporters, npm/Yarn commands, `setup-python.sh`, script install bash, modular `install-stack.sh`, `verify-and-stage-pkgs.sh`, `dnsmasq.conf`, `/etc/resolver/<tld>`, OpenSSL SAN `.cnf`, `setup-ssl.sh`, `build-universal-dmg.sh`, `Package.swift`, SwiftUI shell, source-aware `launchd/*.plist`, `.mega-linter.yml`, and all 8 GitHub Actions workflows).
- `src/utils/dmgExporter.ts`: Client-side ZIP packager using `jszip` with sanitized archive filenames.
- `src/utils/telemetry.ts`: Pure telemetry aggregator (`computeStackTelemetry`), browser Performance/Storage/Memory collector (`captureBrowserTelemetry`), and secret-redacted JSON report builder (`buildTelemetryReportJson`).
- `src/utils/stackGenerators.test.ts` & `src/utils/telemetry.test.ts`: Automated unit test suites using Node's built-in `node:test` runner via `tsx`.
- `src/components/*`: Modular accessible React views (secondary routes lazy-loaded via `React.lazy` + `Suspense` for fast initial LCP) including `TelemetryView.tsx`, `MysqlDataExplorer.tsx`, `MysqlView.tsx`, `AppsCatalogView.tsx`, `NodeAppsView.tsx`, and dual-theme Tailwind CSS v4 tokens.

## Security Policy Notes
- **Telemetry Export Redaction**: `buildTelemetryReportJson` excludes raw environment variable values whose keys match secret/token/password/key patterns, exporting only key names and redaction flags.
- **MySQL Password Reset**: Plaintext passwords are never saved to `localStorage`; only the `lastPasswordReset` date and selected auth plugin are persisted, form password inputs are cleared immediately after generating the preview and on modal close, and the generated `ALTER USER` SQL stays strictly ephemeral in modal memory.
- **Form Boundary Validation**: MySQL user hosts reject quotes/whitespace/control characters and duplicates, SSL SAN entries validate via `validateDomain(san, true)`, and optional Node.js domains validate via `validateDomain`.
- **CSV Export Protection**: String cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` to neutralize spreadsheet formula injection.
- **Client-side SQL Console**: Uses strict regex parsing over in-memory table arrays (zero `eval` or `Function`).

## Node.js LTS 20–26, Python 3.10–3.15 & MySQL 5.7–9.7 Policy
As of December 2026:
- **MySQL**: `9.7.4 LTS` (latest LTS, Oct 2026 — default), `9.7.2 LTS` (Jul 2026), `8.4.13 LTS` (active LTS bridge release), `8.0.46 (EOL)` (final 8.0 release, Apr 2026), `5.7.44 (EOL)` (final 5.7 release, Oct 2023 — removed from Homebrew core, legacy archive only). Upgrading 8.0 → 9.7 requires stepping through 8.4 LTS first.
- **Node.js**: `26.15.1 LTS` (*Lithium*, Active LTS), `24.24.0 LTS` (*Krypton*), `22.24.0 LTS` (*Jod*), `20.20.2 (EOL)` (legacy compatibility only).
- **Python**: `3.15.3` (current stable), `3.14.11` (maintenance), `3.13.18` / `3.12.16` / `3.11.18` (security), `3.10.22 (EOL)` (Oct 2026 EOL, legacy only).

## macOS SSL Policy Note
Apple macOS 12+ and Chromium/Safari browsers reject newly issued TLS server leaf certificates with validity exceeding 398 days (Apple Support HT211025). SparkStackForge `1.1.4` enforces `MACOS_MAX_LEAF_CERT_DAYS = 397` across default certificates, newly issued certificates, renewals, and `scripts/setup-ssl.sh`.

## Local Tooling & Platform Honesty Note
This Linux container runs `tsc --noEmit`, `vite build`, `bun audit`, `npx --yes tsx --test`, `bash -n`, and headless Chromium Playwright checks. Native macOS `.dmg` and `.pkg` compilation (`swift build`, `lipo`, `pkgbuild`, `codesign`, `hdiutil`, `notarytool`) must run on macOS 12+ or the included GitHub Actions `macos-15` / `macos-15-intel` runners. External linters (`trunk`, `sonar-scanner`, `eslint`, `biome`, `prettier`, `shellcheck`, `markdownlint`, `actionlint`, `yamllint`, `zizmor`, `rg`, `jq`) are not installed in this container — CI runs `actionlint v1.7.12`, **MegaLinter v10** (`ci_light` without Java/C++), **zizmor**, **Gitleaks v3**, **CodeQL v4**, and **Dependency Review v5** automatically on GitHub. Git is not initialized inside the container workspace (`.git` absent); use the AI Studio GitHub/Publish UI controls to push or deploy externally.
