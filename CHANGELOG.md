# Changelog

## 1.1.4 (2026-12-19)
### Branding & Runtime Stack
- Renamed the project to **SparkStackForge** across UI branding, `package.json`, HTML SEO/OpenGraph/Twitter/JSON-LD metadata, bundle IDs (`com.sparkstackforge.macos`), generated configs, LaunchAgents, and documentation.
- Updated **Node.js LTS 20–26** catalog to verified December 2026 releases: `26.15.1 LTS` (Active LTS, CVE-2026-143945 patched), `24.24.0 LTS` (Maintenance LTS, CVE-2026-143884 patched), `22.24.0 LTS` (Maintenance LTS, TLS/`undici` security release), and `20.20.2 (EOL)` (legacy compatibility only, highlighted in amber).
- Updated **Apache HTTP Server** to `2.4.72` (fallback `2.4.66`).
- Updated **Nginx** to `1.30.9` stable (with `1.31.11` mainline and `1.28.4` options).
- Added full **PHP 8.1–8.6** support (`8.6.1`, `8.5.14`, `8.4.29`, `8.3.38`, `8.2.37`, `8.1.34`) in both service switcher and Virtual Host editor.
- Updated **MySQL** to `8.4.13 LTS` (with `8.4.12 LTS` and `8.0.45`) and **Homebrew** install script to `mysql@8.4` and `openssl@3`.
- Enforced **macOS 12+ compliant 397-day TLS leaf certificate validity** (Apple HT211025) along with `subjectKeyIdentifier`, `authorityKeyIdentifier`, `extendedKeyUsage = serverAuth`, and `openssl@3` auto-detection.
- Synchronized release version `1.1.4` across `package.json`, app defaults, sidebar footer, HTML JSON-LD, generated `CHANGELOG.md`, `README.md`, `DOCNOTE.md`, and `DEPLOYMENT.md`.

### Bug Fixes, Security & Quality Hardening
- Fixed SSL port conflict resolution button in `OverviewView` so clicking "Edit conflicting port" strips the `-ssl` suffix and targets the owning service row correctly.
- Widened the service version selector from `w-32` to `w-36` so full Node.js LTS 20–26 labels (`20.20.2 (EOL)`, `24.24.0 LTS`) display cleanly without truncation.
- Added seamless `localStorage` migration from legacy `stackforge-state-v1` / `stackforge-theme` keys to `sparkstackforge-state-v1` / `sparkstackforge-theme`, preserving user hosts, DNS records, and databases while migrating default branding and older Node.js LTS strings (`24.13.0 LTS` → `24.24.0 LTS`, `22.22.0 LTS` → `22.24.0 LTS`).
- Sanitized the live Nginx reverse proxy preview snippet in `NodeAppsView` against control characters and quote/semicolon injection.
- Added config/directive/newline sanitization across Nginx, Apache, PHP, MySQL, `dnsmasq`, and OpenSSL generators, plus XML escaping in `launchd/*.plist` and strict filename sanitization for downloads and ZIP archives.
- Blocked parent directory traversal (`..`) and control characters in path, domain, and DNS validators.
- Hardened generated `nginx.conf` (`server_tokens off;`), `httpd.conf` (`ServerTokens Prod`, `ServerSignature Off`, `SSLProtocol -all +TLSv1.2 +TLSv1.3`), and `php.ini` (`expose_php = Off`).
- Replaced static database password placeholder with explicit `REPLACE_WITH_LOCAL_PASSWORD` marker, switched SSL serial generation to `crypto.getRandomValues`, and used a deterministic monotonic PID counter.

### SEO & Documentation
- Updated `<title>`, `<meta name="description">`, OpenGraph, Twitter Card, `theme-color`, `robots`, canonical URL resolution, and Schema.org `WebApplication` JSON-LD for **SparkStackForge 1.1.4**.
- Rebuilt `README.md`, `DEPLOYMENT.md`, `DOCNOTE.md`, and `CHANGELOG.md` at version `1.1.4`.

## 1.0.0 (2026-12-19)
- Initial release of SparkStackForge unified local web stack manager and Universal DMG builder.
