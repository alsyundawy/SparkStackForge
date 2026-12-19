import { Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { downloadTextFile } from '../utils/dmgExporter';

interface CodeBlockProps {
  title: string;
  content: string;
  filename?: string;
  maxHeightClass?: string;
}

export function CodeBlock({
  title,
  content,
  filename,
  maxHeightClass = 'max-h-[420px]',
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B]">
        <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {title}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {filename && (
            <button
              type="button"
              onClick={() => downloadTextFile(filename, content)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>
      <pre
        className={`p-4 overflow-auto ${maxHeightClass} font-mono text-[12.5px] leading-relaxed text-slate-800 dark:text-slate-200 bg-white dark:bg-[#12151B]`}
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}
