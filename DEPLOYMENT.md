# Deployment Guide — SparkStackForge 1.1.4

## 1. Web Application Deployment
Verify dependencies, types, unit tests, and the production bundle before deploying:

```bash
bun audit
npm run lint
npx --yes tsx --test src/utils/stackGenerators.test.ts
npm run build
```

Serve the compiled static output inside `dist/` behind any HTTPS web host (Cloud Run, Nginx, Caddy, Cloudflare Pages). Ensure `index.html` is served for SPA routes and static assets under `/assets/` and `/src/assets/images/` are cached with immutable headers.

## 2. Building the macOS 12+ Universal `.dmg`
Because `.dmg` packaging, code signing, and notarization require Apple's macOS toolchain:

1. Open SparkStackForge **Universal DMG** view.
2. Confirm **Application name** (`SparkStackForge`), **Bundle ID** (`com.sparkstackforge.macos`), **Version** (`1.1.4`), **Minimum macOS** (`12.0 Monterey`), and **CPU architecture** (`Universal arm64 + x86_64`).
3. Click **Download DMG Builder (.zip)**.
4. Extract on a Mac running macOS 12.0+ with Xcode Command Line Tools (`xcode-select --install`), then run:

```bash
chmod +x build-universal-dmg.sh scripts/*.sh
./build-universal-dmg.sh
```

The script produces:
- `dist/SparkStackForge-1.1.4-macOS12.0+-universal.dmg`
- `dist/SparkStackForge-1.1.4-macOS12.0+-universal.dmg.sha256`

### Node.js LTS 20–26 Runtime Pinning on macOS
The installer script installs Homebrew `node` (latest Active LTS `26.15.1 LTS`). Teams maintaining older services can pin **Node.js 24 LTS** (`24.24.0 LTS`) or **Node.js 22 LTS** (`22.24.0 LTS`) via `brew install node@24 node@22` or a version manager (`fnm` / `nvm`). Node.js `20.20.2` is End-of-Life (April 30, 2026) and should only be used for legacy migration environments.

### Automated CI Build (No Local Mac Needed)
Push the extracted folder to a GitHub repository and run `.github/workflows/build-macos-dmg.yml` on `macos-14`. Download the compiled Universal `.dmg` artifact from the GitHub Actions run summary.

### Installing Local SSL on macOS 12+
After installing or configuring the stack, run `bash scripts/setup-ssl.sh`. It creates the Root CA, trusts it in `/Library/Keychains/System.keychain`, and issues **397-day** SAN leaf certificates compatible with Safari, Chrome, Firefox, and `curl` on macOS 12+.
