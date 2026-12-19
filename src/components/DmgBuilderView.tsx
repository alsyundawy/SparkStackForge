import { ArrowRight, CheckCircle2, Download, Folder } from 'lucide-react';
import { useState } from 'react';
import { APP_ICON_PATH, APP_NAME } from '../data/defaults';
import type { DmgBuildConfig, StackState } from '../types/stack';
import { exportUniversalDmgBundleZip } from '../utils/dmgExporter';
import {
  generateApachePkgWorkflow,
  generateBuilderReadme,
  generateCiLintWorkflow,
  generateCiSecurityWorkflow,
  generateGitHubWorkflow,
  generateInstallScript,
  generateMegaLinterConfig,
  generateMysqlPkgWorkflow,
  generateNginxPkgWorkflow,
  generateNodePkgWorkflow,
  generatePackageSwift,
  generatePhpPkgWorkflow,
  generateSwiftAppShell,
  generateUniversalDmgScript,
  generateVerifyStagePkgsScript,
} from '../utils/stackGenerators';
import {
  validateAbsolutePath,
  validateBundleId,
  validateGithubRepo,
} from '../utils/validation';
import { MODULAR_SERVICE_IDS } from '../types/stack';
import { RUNTIME_SOURCE_OPTIONS } from '../data/defaults';
import { CodeBlock } from './CodeBlock';

interface DmgBuilderViewProps {
  state: StackState;
  onUpdateConfig: (patch: Partial<DmgBuildConfig>) => void;
}

type ScriptTab =
  | 'dmg'
  | 'gha'
  | 'pkg-apache'
  | 'pkg-nginx'
  | 'pkg-php'
  | 'pkg-mysql'
  | 'pkg-node'
  | 'ci-lint'
  | 'ci-security'
  | 'megalinter'
  | 'verify-pkgs'
  | 'install'
  | 'swiftpkg'
  | 'swiftapp'
  | 'readme';

export function DmgBuilderView({ state, onUpdateConfig }: DmgBuilderViewProps) {
  const { dmgConfig } = state;
  const [scriptTab, setScriptTab] = useState<ScriptTab>('dmg');
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const safeName = dmgConfig.appName.replace(/\s+/g, '') || APP_NAME;
  const dmgOutputName = `${safeName}-${dmgConfig.version}-macOS${dmgConfig.minMacOS}+-${dmgConfig.architectures}.dmg`;

  async function handleExportZip() {
    setErrorMessage(null);
    const bundleCheck = validateBundleId(dmgConfig.bundleId);
    if (!bundleCheck.valid) {
      setErrorMessage(bundleCheck.error ?? 'Invalid bundle identifier.');
      return;
    }
    const pathCheck = validateAbsolutePath(dmgConfig.rootPath);
    if (!pathCheck.valid) {
      setErrorMessage(pathCheck.error ?? 'Invalid default Sites directory.');
      return;
    }
    const repoCheck = validateGithubRepo(dmgConfig.githubRepo);
    if (!repoCheck.valid) {
      setErrorMessage(repoCheck.error ?? 'Invalid GitHub repository.');
      return;
    }

    setExporting(true);
    try {
      const filename = await exportUniversalDmgBundleZip(state);
      setExportMessage(`Downloaded ${filename}`);
    } catch {
      setErrorMessage('Could not create the builder archive. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  const scriptMap: Record<ScriptTab, { title: string; filename: string; content: string }> = {
    dmg: {
      title: 'build-universal-dmg.sh',
      filename: 'build-universal-dmg.sh',
      content: generateUniversalDmgScript(dmgConfig),
    },
    gha: {
      title: '.github/workflows/build-macos-dmg.yml',
      filename: 'build-macos-dmg.yml',
      content: generateGitHubWorkflow(dmgConfig),
    },
    'pkg-apache': {
      title: '.github/workflows/build-pkg-apache.yml',
      filename: 'build-pkg-apache.yml',
      content: generateApachePkgWorkflow(dmgConfig),
    },
    'pkg-nginx': {
      title: '.github/workflows/build-pkg-nginx.yml',
      filename: 'build-pkg-nginx.yml',
      content: generateNginxPkgWorkflow(dmgConfig),
    },
    'pkg-php': {
      title: '.github/workflows/build-pkg-php.yml',
      filename: 'build-pkg-php.yml',
      content: generatePhpPkgWorkflow(dmgConfig),
    },
    'pkg-mysql': {
      title: '.github/workflows/build-pkg-mysql.yml',
      filename: 'build-pkg-mysql.yml',
      content: generateMysqlPkgWorkflow(dmgConfig),
    },
    'pkg-node': {
      title: '.github/workflows/build-pkg-nodejs.yml',
      filename: 'build-pkg-nodejs.yml',
      content: generateNodePkgWorkflow(dmgConfig),
    },
    'ci-lint': {
      title: '.github/workflows/ci-lint.yml',
      filename: 'ci-lint.yml',
      content: generateCiLintWorkflow(),
    },
    'ci-security': {
      title: '.github/workflows/ci-security.yml',
      filename: 'ci-security.yml',
      content: generateCiSecurityWorkflow(),
    },
    megalinter: {
      title: '.mega-linter.yml',
      filename: '.mega-linter.yml',
      content: generateMegaLinterConfig(),
    },
    'verify-pkgs': {
      title: 'scripts/verify-and-stage-pkgs.sh',
      filename: 'verify-and-stage-pkgs.sh',
      content: generateVerifyStagePkgsScript(),
    },
    install: {
      title: 'scripts/install-stack.sh',
      filename: 'install-stack.sh',
      content: generateInstallScript(state),
    },
    swiftpkg: {
      title: 'Package.swift',
      filename: 'Package.swift',
      content: generatePackageSwift(dmgConfig),
    },
    swiftapp: {
      title: `Sources/${safeName}App.swift`,
      filename: `${safeName}App.swift`,
      content: generateSwiftAppShell(state),
    },
    readme: {
      title: 'README.md',
      filename: 'README.md',
      content: generateBuilderReadme(state),
    },
  };

  const modularServices = state.services.filter((s) =>
    MODULAR_SERVICE_IDS.includes(s.id)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Universal DMG builder
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Package Apache, Nginx, PHP 8.1–8.6, Node.js LTS 20–26, Python 3.10–3.15, Yarn/npm, MySQL 5.7–9.7 (9.7 LTS), Apps &amp; Frameworks, DNS, SSL, and CI lint/security workflows into a macOS {dmgConfig.minMacOS}+ Universal installer bundle.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportZip}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Packaging...' : 'Download DMG Builder (.zip)'}
        </button>
      </div>

      {exportMessage && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 text-sm rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {exportMessage} — Run <span className="font-mono">./build-universal-dmg.sh</span> on macOS 12+ (or push to GitHub Actions) to emit <span className="font-mono">{dmgOutputName}</span>.
          </span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 text-sm rounded-xl border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium truncate">{dmgConfig.volumeName}</span>
            <span className="font-mono text-slate-400 shrink-0">
              {dmgConfig.architectures === 'universal'
                ? 'arm64 + x86_64'
                : dmgConfig.architectures}
            </span>
          </div>
          <div className="flex-1 p-8 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100/80 dark:from-[#161920] dark:to-[#111318]">
            <div className="flex items-center justify-center gap-6 sm:gap-10">
              <div className="flex flex-col items-center gap-2.5">
                <div className="h-20 w-20 rounded-[18px] overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-white shadow-sm">
                  <img
                    src={APP_ICON_PATH}
                    alt={`${dmgConfig.appName} installer icon`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover scale-[1.52]"
                  />
                </div>
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {dmgConfig.appName}.app
                </span>
              </div>
              <ArrowRight className="h-6 w-6 text-slate-400 shrink-0" aria-hidden="true" />
              <div className="flex flex-col items-center gap-2.5">
                <div className="h-20 w-20 rounded-[18px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1D222B] flex items-center justify-center shadow-sm">
                  <Folder className="h-9 w-9 text-[#0A66D6] dark:text-blue-400" />
                </div>
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Applications
                </span>
              </div>
            </div>
            <p className="mt-7 font-mono text-xs text-slate-500 dark:text-slate-400 text-center break-all">
              {dmgOutputName}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 text-center max-w-xs">
              Drag to Applications on macOS {dmgConfig.minMacOS} Monterey or newer. Both Apple Silicon and Intel binaries are linked via <span className="font-mono">lipo</span>.
            </p>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Final <span className="font-mono">.dmg</span> signing and modular <span className="font-mono">.pkg</span> builds run on macOS 12+ or GitHub Actions <span className="font-mono">macos-15</span> / <span className="font-mono">macos-15-intel</span> runners.
          </div>
        </div>

        <div className="xl:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Installer metadata & build flags
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Application name
              </span>
              <input
                type="text"
                value={dmgConfig.appName}
                onChange={(e) => onUpdateConfig({ appName: e.target.value })}
                className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Bundle identifier
              </span>
              <input
                type="text"
                value={dmgConfig.bundleId}
                onChange={(e) => onUpdateConfig({ bundleId: e.target.value })}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Version
              </span>
              <input
                type="text"
                value={dmgConfig.version}
                onChange={(e) => onUpdateConfig({ version: e.target.value })}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Build number
              </span>
              <input
                type="text"
                value={dmgConfig.buildNumber}
                onChange={(e) => onUpdateConfig({ buildNumber: e.target.value })}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Minimum macOS version
              </span>
              <select
                value={dmgConfig.minMacOS}
                onChange={(e) =>
                  onUpdateConfig({
                    minMacOS: e.target.value as DmgBuildConfig['minMacOS'],
                  })
                }
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="12.0">macOS 12.0 Monterey</option>
                <option value="13.0">macOS 13.0 Ventura</option>
                <option value="14.0">macOS 14.0 Sonoma</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                CPU architecture
              </span>
              <select
                value={dmgConfig.architectures}
                onChange={(e) =>
                  onUpdateConfig({
                    architectures: e.target.value as DmgBuildConfig['architectures'],
                  })
                }
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="universal">Universal (arm64 + x86_64)</option>
                <option value="arm64">Apple Silicon only (arm64)</option>
                <option value="x86_64">Intel only (x86_64)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                DMG compression format
              </span>
              <select
                value={dmgConfig.compression}
                onChange={(e) =>
                  onUpdateConfig({
                    compression: e.target.value as DmgBuildConfig['compression'],
                  })
                }
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="UDZO">UDZO (zlib · macOS 12+)</option>
                <option value="ULFO">ULFO (lzfse · compact)</option>
                <option value="UDBZ">UDBZ (bzip2)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Default Sites directory
              </span>
              <input
                type="text"
                value={dmgConfig.rootPath}
                onChange={(e) => onUpdateConfig({ rootPath: e.target.value })}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Code signing identity (leave blank for ad-hoc)
            </span>
            <input
              type="text"
              value={dmgConfig.signingIdentity}
              onChange={(e) => onUpdateConfig({ signingIdentity: e.target.value })}
              placeholder="Developer ID Application: Your Name (TEAMID)"
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              GitHub repository (for modular PKG downloads &amp; DMG runner)
            </span>
            <input
              type="text"
              value={dmgConfig.githubRepo}
              onChange={(e) => onUpdateConfig({ githubRepo: e.target.value })}
              placeholder="sparkstackforge/sparkstackforge"
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm">
            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={dmgConfig.bundleModularPkgs}
                onChange={(e) =>
                  onUpdateConfig({ bundleModularPkgs: e.target.checked })
                }
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Bundle modular .pkg files
            </label>
            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={dmgConfig.notarize}
                onChange={(e) => onUpdateConfig({ notarize: e.target.checked })}
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Apple notarization
            </label>
            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={dmgConfig.installLaunchAgents}
                onChange={(e) =>
                  onUpdateConfig({ installLaunchAgents: e.target.checked })
                }
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Install LaunchAgents
            </label>
            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={dmgConfig.includeHomebrewFallback}
                onChange={(e) =>
                  onUpdateConfig({ includeHomebrewFallback: e.target.checked })
                }
                className="h-4 w-4 accent-[#0A66D6]"
              />
              Homebrew fallback
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active modular runtime sources (change per service in Services view)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {modularServices.map((svc) => {
                const srcLabel =
                  RUNTIME_SOURCE_OPTIONS.find(
                    (opt) => opt.value === (svc.source ?? 'native')
                  )?.shortLabel ?? 'Native';
                return (
                  <div
                    key={svc.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#12151B] px-2.5 py-2 text-xs"
                  >
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {svc.id.toUpperCase()}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {srcLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <div
          role="tablist"
          aria-label="Build script and GitHub Actions workflow preview"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
        >
          {(
            [
              ['dmg', 'build-universal-dmg.sh'],
              ['gha', 'DMG Runner YAML'],
              ['pkg-apache', 'Apache PKG'],
              ['pkg-nginx', 'Nginx PKG'],
              ['pkg-php', 'PHP 8.1–8.6 PKG'],
              ['pkg-mysql', 'MySQL PKG'],
              ['pkg-node', 'Node.js PKG'],
              ['ci-lint', 'CI Lint & MegaLinter'],
              ['ci-security', 'CI Security'],
              ['megalinter', '.mega-linter.yml'],
              ['verify-pkgs', 'verify-pkgs.sh'],
              ['install', 'install-stack.sh'],
              ['swiftpkg', 'Package.swift'],
              ['swiftapp', 'SwiftUI App'],
              ['readme', 'README.md'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={scriptTab === id}
              onClick={() => setScriptTab(id)}
              className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scriptTab === id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <CodeBlock
          title={scriptMap[scriptTab].title}
          filename={scriptMap[scriptTab].filename}
          content={scriptMap[scriptTab].content}
          maxHeightClass="max-h-[420px]"
        />
      </section>
    </div>
  );
}
