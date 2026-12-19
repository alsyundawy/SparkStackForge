# Documentation Notes — SparkStackForge 1.1.4

## Module Map
- `src/types/stack.ts`: Domain schema for services (including `python`), virtual hosts, DNS records, SSL certificates, Node.js apps (with `packageManager`, `yarnVersion`, `packages`), MySQL databases/tables/columns/users, installed scripts, and DMG build settings.
- `src/data/defaults.ts`: Unified `APP_NAME = 'SparkStackForge'`, `APP_VERSION = '1.1.4'`, `STORAGE_KEY` / `LEGACY_STORAGE_KEY`, `PHP_MAJOR_MINOR_OPTIONS` (8.1–8.6), `NODE_LTS_OPTIONS` (26/24/22/20 LTS), `PYTHON_VERSION_OPTIONS` (3.10–3.15), `YARN_VERSION_OPTIONS` (`4.19.0`, `1.22.22`), `NPM_VERSION` (`11.21.3`), and starter MySQL table datasets.
- `src/data/scriptCatalog.ts`: 21 verified open-source CMS, admin UI, e-commerce, database tool, PHP, Python, and Node.js starter templates (WordPress, Joomla, Drupal, Moodle, OpenCart, PrestaShop, AdminLTE, Laravel, Symfony, CodeIgniter, CakePHP, Yii, Slim, Laminas, Phalcon, FlightPHP, phpMyAdmin, Django, FastAPI, Flask, Next.js).
- `src/utils/validation.ts`: Pure validators (domain/wildcard, port bounds, absolute path with traversal guard, DNS records with newline guard, SQL identifier, bundle ID, npm/Yarn package name, password strength) and port conflict detector.
- `src/utils/stackGenerators.ts`: Pure sanitized config generators (`nginx.conf`, `httpd.conf`, `php.ini`, `my.cnf`, `init-mysql.sql`, password reset SQL, `mysql-reset-root.sh`, SQL/CSV table exporters, npm/Yarn commands, `setup-python.sh`, script install bash, `dnsmasq.conf`, `/etc/resolver/<tld>`, OpenSSL SAN `.cnf`, `setup-ssl.sh`, `build-universal-dmg.sh`, `Package.swift`, SwiftUI shell, `launchd/*.plist`, GitHub Actions workflow).
- `src/utils/dmgExporter.ts`: Client-side ZIP packager using `jszip` with sanitized archive filenames.
- `src/utils/stackGenerators.test.ts`: Automated unit test suite using Node's built-in `node:test` runner via `tsx`.
- `src/components/*`: Modular accessible React views including `MysqlDataExplorer.tsx`, `MysqlView.tsx`, `AppsCatalogView.tsx`, `NodeAppsView.tsx`, and dual-theme Tailwind CSS v4 tokens.

## Security Policy Notes
- **MySQL Password Reset**: Plaintext passwords are never saved to `localStorage`; only the `lastPasswordReset` date and selected auth plugin are persisted, form password inputs are cleared immediately after generating the preview and on modal close, and the generated `ALTER USER` SQL stays strictly ephemeral in modal memory.
- **Form Boundary Validation**: MySQL user hosts reject quotes/whitespace/control characters and duplicates, SSL SAN entries validate via `validateDomain(san, true)`, and optional Node.js domains validate via `validateDomain`.
- **CSV Export Protection**: String cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` to neutralize spreadsheet formula injection.
- **Client-side SQL Console**: Uses strict regex parsing over in-memory table arrays (zero `eval` or `Function`).

## Node.js LTS 20–26 & Python 3.10–3.15 Policy
As of December 2026:
- **Node.js**: `26.15.1 LTS` (*Lithium*, Active LTS), `24.24.0 LTS` (*Krypton*), `22.24.0 LTS` (*Jod*), `20.20.2 (EOL)` (legacy compatibility only).
- **Python**: `3.15.3` (current stable), `3.14.11` (maintenance), `3.13.18` / `3.12.16` / `3.11.18` (security), `3.10.22 (EOL)` (Oct 2026 EOL, legacy only).

## macOS SSL Policy Note
Apple macOS 12+ and Chromium/Safari browsers reject newly issued TLS server leaf certificates with validity exceeding 398 days (Apple Support HT211025). SparkStackForge `1.1.4` enforces `MACOS_MAX_LEAF_CERT_DAYS = 397` across default certificates, newly issued certificates, renewals, and `scripts/setup-ssl.sh`.

## Local Tooling & Platform Honesty Note
This Linux container runs `tsc --noEmit`, `vite build`, `bun audit`, `npx --yes tsx --test`, and headless Chromium Playwright checks. Native macOS `.dmg` compilation (`swift build`, `lipo`, `codesign`, `hdiutil`, `notarytool`) must run on macOS 12+ or the included GitHub Actions `macos-14` runner. External linters (`trunk`, `sonar-scanner`, `eslint`, `biome`, `prettier`, `shellcheck`, `markdownlint`) are not installed in this container. Git is not initialized inside the container workspace; use the AI Studio GitHub/Publish UI controls to sync or deploy externally.
