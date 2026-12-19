# Documentation Notes — SparkStackForge 1.1.4

## Module Map
- `src/types/stack.ts`: Domain schema for services, virtual hosts, DNS records, SSL certificates, Node.js apps, MySQL databases/users, and DMG build settings.
- `src/data/defaults.ts`: Unified `APP_NAME = 'SparkStackForge'`, `APP_VERSION = '1.1.4'`, `STORAGE_KEY` / `LEGACY_STORAGE_KEY`, `PHP_MAJOR_MINOR_OPTIONS` (8.1–8.6), `NODE_LTS_OPTIONS` (26/24/22/20 LTS), `NODE_LEGACY_VERSION_MAP`, and verified December 2026 default catalog.
- `src/utils/validation.ts`: Pure validators (domain/wildcard, port bounds, absolute path with traversal guard, DNS records with newline guard, SQL identifier, bundle ID) and port conflict detector.
- `src/utils/stackGenerators.ts`: Pure sanitized config generators (`nginx.conf`, `httpd.conf`, `php.ini`, `my.cnf`, `init-mysql.sql`, `dnsmasq.conf`, `/etc/resolver/<tld>`, OpenSSL SAN `.cnf`, `setup-ssl.sh`, `build-universal-dmg.sh`, `Package.swift`, SwiftUI shell, `launchd/*.plist`, GitHub Actions workflow).
- `src/utils/dmgExporter.ts`: Client-side ZIP packager using `jszip` with sanitized archive filenames.
- `src/utils/stackGenerators.test.ts`: Automated unit test suite using Node's built-in `node:test` runner via `tsx`.
- `src/components/*`: Modular accessible React views with dual-theme Tailwind CSS v4 tokens and tabular numerals.

## Node.js LTS 20–26 Compatibility Policy
As of December 2026:
- **26.15.1 LTS** (*Lithium*): Recommended default Active LTS (CVE-2026-143945 patched).
- **24.24.0 LTS** (*Krypton*): Maintenance LTS (CVE-2026-143884 patched).
- **22.24.0 LTS** (*Jod*): Maintenance LTS (Dec 2026 security release; EOL April 30, 2027).
- **20.20.2 (EOL)** (*Iron*): Reached End-of-Life on April 30, 2026; retained solely for legacy app compatibility and marked visibly in amber in the UI.

## macOS SSL Policy Note
Apple macOS 12+ and Chromium/Safari browsers reject newly issued TLS server leaf certificates with validity exceeding 398 days (Apple Support HT211025). SparkStackForge `1.1.4` enforces `MACOS_MAX_LEAF_CERT_DAYS = 397` across default certificates, newly issued certificates, renewals, and `scripts/setup-ssl.sh`.

## Local Tooling & Platform Honesty Note
This Linux container runs `tsc --noEmit`, `vite build`, `bun audit`, `npx --yes tsx --test`, and headless Chromium Playwright checks. Native macOS `.dmg` compilation (`swift build`, `lipo`, `codesign`, `hdiutil`, `notarytool`) must run on macOS 12+ or the included GitHub Actions `macos-14` runner. External linters (`trunk`, `sonar-scanner`, `eslint`, `biome`, `prettier`, `shellcheck`, `markdownlint`) are not installed in this container. Git is not initialized inside the container workspace; use the AI Studio GitHub/Publish UI controls to sync or deploy externally.
