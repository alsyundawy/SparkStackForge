# StackForge — Local Web Stack for macOS 12+ (Universal DMG)

Unified desktop workbench for configuring and packaging **Apache**, **Nginx**, **PHP-FPM**, **Node.js**, **MySQL**, **DNS (dnsmasq)**, **Local SSL CA**, and **Virtual Hosts** targeting **macOS 12.0 Monterey or later** (`arm64` + `x86_64` Universal `.dmg`).

## Key Features
- **Service Control**: Start, stop, restart, switch versions, edit ports with live conflict detection, toggle auto-start, and inspect per-service logs.
- **Virtual Hosts**: Full CRUD for Nginx, Apache, and Node.js reverse-proxy hosts with instant config generation and optional automatic DNS `A` record creation.
- **DNS Resolver**: Wildcard `.test` resolution via `dnsmasq`, zone record CRUD (`A`, `AAAA`, `CNAME`, `MX`, `TXT`), and `/etc/resolver/<tld>` snippet generation.
- **SSL & Local CA**: Root CA trust toggle, ECDSA P-256 / RSA leaf certificate issuance, renewal, revocation, and OpenSSL SAN config + shell script generation.
- **Node.js Apps**: Manage multiple LTS runtimes side by side with environment variables and generated Nginx reverse proxy directives.
- **MySQL**: Manage databases, users, privileges, `my.cnf` parameters, and export `init-mysql.sql`.
- **Universal DMG Builder**: Download a complete `.zip` build suite containing `Package.swift`, a minimal SwiftUI app shell, `build-universal-dmg.sh` (`lipo` universal `arm64` + `x86_64`, `-mmacosx-version-min=12.0`, `codesign`, `hdiutil`, optional `notarytool`), LaunchAgents, and a GitHub Actions `macos-14` workflow.

## Development & Tests
```bash
npm install
npm run lint
npm run build
npx --yes tsx --test src/utils/stackGenerators.test.ts
```

## Building the Native `.dmg` on macOS
Export the archive from the **Universal DMG** screen inside StackForge, extract it on macOS 12+, and run:
```bash
chmod +x build-universal-dmg.sh scripts/*.sh
./build-universal-dmg.sh
```
