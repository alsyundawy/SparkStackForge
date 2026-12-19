# SparkStackForge 1.1.4 — Local Web Stack for macOS 12+ (Universal DMG)

Unified workbench for configuring and packaging **Apache 2.4.72**, **Nginx 1.30.9 (stable)**, **PHP 8.1–8.6**, **Node.js LTS 20–26**, **MySQL 8.4.13 LTS**, **DNS (dnsmasq)**, **macOS-compatible Local SSL CA**, and **Virtual Hosts** targeting **macOS 12.0 Monterey or later** (`arm64` + `x86_64` Universal `.dmg`).

## Verified Runtime Catalog (v1.1.4 · December 2026)
- **Apache HTTP Server**: `2.4.72` (latest GA, HTTP/2 patched) · `2.4.66`
- **Nginx**: `1.30.9` (latest stable) · `1.31.11` (mainline) · `1.28.4`
- **PHP-FPM**: `8.6.1`, `8.5.14`, `8.4.29`, `8.3.38`, `8.2.37`, `8.1.34` (all branches 8.1–8.6)
- **Node.js LTS (20–26)**:
  - `26.15.1 LTS` (*Lithium* — Active LTS, Dec 17 2026, patches CVE-2026-143945)
  - `24.24.0 LTS` (*Krypton* — Maintenance LTS, Dec 9 2026, patches CVE-2026-143884)
  - `22.24.0 LTS` (*Jod* — Maintenance LTS, Dec 9 2026 TLS/`undici` security update)
  - `20.20.2 (EOL)` (*Iron* — End-of-Life Apr 30 2026, legacy compatibility only)
- **MySQL**: `8.4.13 LTS`, `8.4.12 LTS`, `8.0.45`
- **SSL / Local CA**: ECDSA P-256 / RSA 2048 & 4096 with **397-day leaf certificate lifetime** (macOS 12+ / Apple HT211025 compliant), `subjectKeyIdentifier`, `authorityKeyIdentifier`, `extendedKeyUsage = serverAuth`, and `chmod 600` private keys.
- **DNS Resolver**: `dnsmasq` 2.90 wildcard `.test` + `/etc/resolver/<tld>` setup.

## Key Capabilities
- **Service Control**: Start, stop, restart, switch versions, edit ports with live conflict detection (including HTTPS/SSL port collisions), toggle auto-start, and view per-service logs.
- **Virtual Hosts**: Full CRUD for Nginx, Apache, and Node.js reverse proxies with instant config generation and optional automatic DNS `A` record creation.
- **Node.js Multi-LTS Management**: Register and control Express, Next.js, Fastify, Vite, and NestJS apps across Node.js 20–26 with visual EOL labeling for legacy `20.20.2`.
- **Security Hardening**: Newline/directive/shell/XML sanitization across every generated config, reverse proxy snippet, and LaunchAgent; path traversal guards; `crypto.getRandomValues` certificate serials; and no static default database passwords.
- **Universal DMG Builder**: Browser ZIP export (`jszip`) bundling `Package.swift`, a minimal SwiftUI app shell, `build-universal-dmg.sh` (`arm64` + `x86_64`, `-mmacosx-version-min=12.0`, `lipo`, `codesign`, `hdiutil`, optional `notarytool`), LaunchAgents, and a GitHub Actions `macos-14` workflow.

## Verification Commands
```bash
npm run lint
npm run build
bun audit
npx --yes tsx --test src/utils/stackGenerators.test.ts
```

See [DEPLOYMENT.md](./DEPLOYMENT.md), [DOCNOTE.md](./DOCNOTE.md), and [CHANGELOG.md](./CHANGELOG.md) for deployment, architecture, and release details.
