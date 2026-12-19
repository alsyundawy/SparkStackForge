import JSZip from 'jszip';
import type { StackState } from '../types/stack';
import {
  generateAllBundleFiles,
  sanitizeFilenameSegment,
} from './stackGenerators';

export function downloadTextFile(filename: string, content: string): void {
  const safeFilename = sanitizeFilenameSegment(filename);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function exportUniversalDmgBundleZip(state: StackState): Promise<string> {
  const zip = new JSZip();
  const safeName = sanitizeFilenameSegment(state.dmgConfig.appName.replace(/\s+/g, ''));
  const safeVer = sanitizeFilenameSegment(state.dmgConfig.version);
  const rootFolder = `${safeName}-${safeVer}-macOS${state.dmgConfig.minMacOS}+-${state.dmgConfig.architectures}`;
  const files = generateAllBundleFiles(state);

  for (const [relativePath, content] of Object.entries(files)) {
    zip.file(`${rootFolder}/${relativePath}`, content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${rootFolder}-builder.zip`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return filename;
}
