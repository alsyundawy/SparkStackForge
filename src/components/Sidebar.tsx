import {
  Activity,
  Cpu,
  Database,
  FileCode2,
  Globe,
  HardDriveDownload,
  LayoutGrid,
  Network,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { APP_ICON_PATH, APP_NAME, APP_VERSION } from '../data/defaults';
import type { NavSection } from '../types/stack';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  counts: {
    runningServices: number;
    totalServices: number;
    telemetryAlerts: number;
    vhosts: number;
    apps: number;
    dns: number;
    certs: number;
    nodeApps: number;
    databases: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Services', icon: LayoutGrid },
  { id: 'telemetry', label: 'Telemetry', icon: Activity },
  { id: 'vhosts', label: 'Virtual Hosts', icon: Globe },
  { id: 'apps', label: 'Apps & Scripts', icon: Package },
  { id: 'dns', label: 'DNS Resolver', icon: Network },
  { id: 'ssl', label: 'SSL & Local CA', icon: ShieldCheck },
  { id: 'node', label: 'Node.js Apps', icon: Cpu },
  { id: 'mysql', label: 'MySQL', icon: Database },
  { id: 'configs', label: 'Config Files', icon: FileCode2 },
  { id: 'dmg', label: 'Universal DMG', icon: HardDriveDownload },
];

export function Sidebar({
  active,
  onSelect,
  counts,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  function getCountLabel(id: NavSection): string | null {
    switch (id) {
      case 'overview':
        return `${counts.runningServices}/${counts.totalServices}`;
      case 'telemetry':
        return counts.telemetryAlerts > 0 ? String(counts.telemetryAlerts) : null;
      case 'vhosts':
        return String(counts.vhosts);
      case 'apps':
        return String(counts.apps);
      case 'dns':
        return String(counts.dns);
      case 'ssl':
        return String(counts.certs);
      case 'node':
        return String(counts.nodeApps);
      case 'mysql':
        return String(counts.databases);
      default:
        return null;
    }
  }

  const navContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#14171D] border-r border-slate-200 dark:border-slate-800/90">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800/90 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-[10px] overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0">
            <img
              src={APP_ICON_PATH}
              alt={`${APP_NAME} app icon`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover scale-[1.52]"
            />
          </div>
          <span className="font-display text-[17px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {APP_NAME}
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const countLabel = getCountLabel(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0A66D6]/10 text-[#0A66D6] dark:bg-[#3B82F6]/15 dark:text-blue-400'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {countLabel !== null && (
                    <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {countLabel}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800/90 text-xs text-slate-500 dark:text-slate-400 space-y-1">
        <p className="font-medium text-slate-700 dark:text-slate-300">
          v{APP_VERSION} · macOS 12.0+
        </p>
        <p className="font-mono tabular-nums">arm64 · x86_64 Universal</p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
