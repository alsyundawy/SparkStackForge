# Deployment Guide — SparkStackForge 1.1.4

## 1. Web Application Deployment
Verify dependencies, types, unit tests, and the production bundle before deploying:

```bash
bun audit
npm run lint
npx --yes tsx --test src/utils/stackGenerators.test.ts src/utils/telemetry.test.ts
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

### Node.js LTS 20–26, Python 3.10–3.15, MySQL 5.7–9.7 & Yarn Pinning on macOS
The installer script installs Homebrew `composer`, `node` (latest Active LTS `26.15.1 LTS`), `python@3.15`, `mysql@9.7` (latest LTS), and runs `corepack enable && corepack prepare yarn@4.19.0 --activate`.
- MySQL LTS pinning: `brew install mysql@9.7` (default LTS) or `brew install mysql@8.4` (bridge LTS); `mysql@8.0` is deprecated/EOL (Apr 2026); `5.7.44` (EOL Oct 2023) was removed from Homebrew core and requires legacy archive tarballs.
- Node.js LTS pinning: `brew install node@24 node@22` (`20.20.2` is EOL).
- Python pinning: `brew install python@3.14 python@3.13 python@3.12 python@3.11` (`3.10.22` is EOL), then run `bash scripts/setup-python.sh` to create `.venv`.

### Resetting the MySQL `root` Password on macOS
Use **MySQL → Users & Reset** in the UI to generate an ephemeral `ALTER USER` statement for any local user. If the `root` password is forgotten, run `bash scripts/mysql-reset-root.sh` from the extracted bundle, which adapts automatically to `mysql@9.7`, `mysql@8.4`, `mysql@8.0`, or legacy `5.7.44` (`mysql_native_password`), restarts with `--skip-grant-tables --skip-networking`, prompts with hidden input, updates both `localhost` and `127.0.0.1`, and restarts cleanly.

### Automated CI Build, Linting & Security (No Local Mac Needed)
Push the extracted folder (or this repository) to GitHub. All workflows use current December 2026 Node 24+ GitHub Action majors (`actions/checkout@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`, `actions/setup-node@v7`, `softprops/action-gh-release@v3`) and run on active `macos-15` (`arm64`), `macos-15-intel` (`x86_64`), and `ubuntu-latest` runners:
- **`.github/workflows/build-macos-dmg.yml`**: Builds the Universal `.dmg` (`macos-15`), fetches pre-built modular `.pkg` files from GitHub Releases (or invokes the reusable component builders when `build_missing_pkgs=true`), verifies SHA-256 checksums via `scripts/verify-and-stage-pkgs.sh`, and embeds `packages/*.pkg` inside the `.dmg`.
- **`.github/workflows/build-pkg-apache.yml`**: Builds standalone Apache `2.4.72` / `2.4.66` `.pkg` installers (`arm64` + `x86_64`).
- **`.github/workflows/build-pkg-nginx.yml`**: Builds standalone Nginx `1.30.9` / `1.31.11` / `1.28.4` `.pkg` installers (`arm64` + `x86_64`).
- **`.github/workflows/build-pkg-php.yml`**: Builds standalone PHP `8.1–8.6` matrix `.pkg` installers (`arm64` + `x86_64`).
- **`.github/workflows/build-pkg-mysql.yml`**: Builds standalone MySQL `5.7–9.7` (`mysql@9.7` LTS default, `mysql@8.4` LTS, `mysql@8.0` EOL) `.pkg` installers (`arm64` + `x86_64`, excluding `var/` datadir).
- **`.github/workflows/build-pkg-nodejs.yml`**: Builds standalone Node.js LTS `20–26` matrix `.pkg` installers (`arm64` + `x86_64`, verified against official `SHASUMS256.txt`).
- **`.github/workflows/ci-lint.yml`**: Runs `npm run lint`, unit tests, `npm run build`, SHA-256 verified **`actionlint v1.7.12`**, and lightweight **MegaLinter v10** (`ghcr.io/oxsecurity/megalinter-ci_light:v10` using `.mega-linter.yml`, disabling heavy Java/C++/Rust/Go linters).
- **`.github/workflows/ci-security.yml`**: Runs **`zizmorcore/zizmor-action@v0.9.0`**, **`gitleaks/gitleaks-action@v3`**, **`github/codeql-action/*@v4`** (`javascript-typescript`, `actions`), and **`actions/dependency-review-action@v5`** on pull requests.

Download compiled `.dmg` / `.pkg` artifacts from the GitHub Actions run summary or publish them to a GitHub Release tagged `v*`.

### Installing Local SSL on macOS 12+
After installing or configuring the stack, run `bash scripts/setup-ssl.sh`. It creates the Root CA, trusts it in `/Library/Keychains/System.keychain`, and issues **397-day** SAN leaf certificates compatible with Safari, Chrome, Firefox, and `curl` on macOS 12+.
