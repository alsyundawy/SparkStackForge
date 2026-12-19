import { FileCode2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { StackState } from '../types/stack';
import { generateAllBundleFiles } from '../utils/stackGenerators';
import { CodeBlock } from './CodeBlock';

interface ConfigsViewProps {
  state: StackState;
}

export function ConfigsView({ state }: ConfigsViewProps) {
  const files = useMemo(() => generateAllBundleFiles(state), [state]);
  const paths = Object.keys(files).sort();
  const [selectedPath, setSelectedPath] = useState<string>('configs/nginx.conf');

  const activePath = files[selectedPath] ? selectedPath : paths[0];
  const filename = activePath.split('/').pop() ?? activePath;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Generated configuration files
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Live output compiled from your active services, virtual hosts, DNS records, SSL certificates, and macOS build options.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
            Bundle manifest · {paths.length} files
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[520px] overflow-y-auto">
            {paths.map((path) => {
              const isSelected = path === activePath;
              return (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(path)}
                    className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-left font-mono text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#0A66D6]/10 text-[#0A66D6] dark:bg-[#3B82F6]/15 dark:text-blue-400 font-medium'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate">{path}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-8">
          <CodeBlock
            title={activePath}
            filename={filename}
            content={files[activePath]}
            maxHeightClass="max-h-[540px]"
          />
        </div>
      </div>
    </div>
  );
}
