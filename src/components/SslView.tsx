import { Code2, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { KeyAlgorithm, SslCertificate, StackState } from '../types/stack';
import {
  MACOS_MAX_LEAF_CERT_DAYS,
  generateOpenSslSanConfig,
  generateSslScript,
} from '../utils/stackGenerators';
import { validateDomain } from '../utils/validation';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface SslViewProps {
  state: StackState;
  onIssueCert: (cert: SslCertificate) => void;
  onRenewCert: (id: string) => void;
  onRevokeCert: (id: string) => void;
  onDeleteCert: (id: string) => void;
  onToggleRootTrust: () => void;
}

function randomSerialHex(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) =>
    b.toString(16).toUpperCase().padStart(2, '0')
  ).join(':');
}

export function SslView({
  state,
  onIssueCert,
  onRenewCert,
  onRevokeCert,
  onDeleteCert,
  onToggleRootTrust,
}: SslViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [inspectCert, setInspectCert] = useState<SslCertificate | null>(null);
  const [cn, setCn] = useState('');
  const [sansInput, setSansInput] = useState('');
  const [algorithm, setAlgorithm] = useState<KeyAlgorithm>('ECDSA-P256');
  const [formError, setFormError] = useState<string | null>(null);

  function openModal() {
    setCn(`service.${state.dnsSettings.tld}`);
    setSansInput(`service.${state.dnsSettings.tld}, *.service.${state.dnsSettings.tld}`);
    setAlgorithm('ECDSA-P256');
    setFormError(null);
    setModalOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const check = validateDomain(cn);
    if (!check.valid) {
      setFormError(check.error ?? 'Invalid common name.');
      return;
    }
    const cleanCn = cn.trim().toLowerCase();
    const parsedSans = sansInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const san of parsedSans) {
      const sanCheck = validateDomain(san, true);
      if (!sanCheck.valid) {
        setFormError(`Invalid SAN "${san}": ${sanCheck.error ?? 'Enter a valid domain or wildcard.'}`);
        return;
      }
    }
    const finalSans = parsedSans.length > 0 ? parsedSans : [cleanCn];

    const today = new Date();
    const expiry = new Date(today);
    expiry.setDate(expiry.getDate() + MACOS_MAX_LEAF_CERT_DAYS);

    onIssueCert({
      id: `cert-${Date.now()}`,
      commonName: cleanCn,
      sans: Array.from(new Set([cleanCn, ...finalSans])),
      algorithm,
      issuedAt: today.toISOString().slice(0, 10),
      expiresAt: expiry.toISOString().slice(0, 10),
      status: 'valid',
      trustedInKeychain: state.rootCa.trustedInSystemKeychain,
      serial: randomSerialHex(),
    });
    setModalOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            SSL & local certificate authority
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Issue SAN certificates signed by your macOS System Keychain Root CA using ECDSA or RSA.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Issue certificate
        </button>
      </div>

      <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <ShieldCheck className="h-5 w-5 text-[#0A66D6] dark:text-blue-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {state.rootCa.commonName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
              {state.rootCa.certPath} · {state.rootCa.validityYears} yr validity
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {state.rootCa.trustedInSystemKeychain ? 'Trusted in Keychain' : 'Untrusted'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={state.rootCa.trustedInSystemKeychain}
            aria-label="Trust Root CA in macOS System Keychain"
            onClick={onToggleRootTrust}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              state.rootCa.trustedInSystemKeychain
                ? 'bg-[#0A66D6] dark:bg-[#3B82F6]'
                : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                state.rootCa.trustedInSystemKeychain
                  ? 'translate-x-4.5'
                  : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5">Common name</th>
                <th className="py-3 px-4">Algorithm</th>
                <th className="py-3 px-4">Expires</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {state.certificates.map((cert) => (
                <tr
                  key={cert.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 min-w-[220px]">
                    <div className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                      {cert.commonName}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                      {cert.sans.join(', ')}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {cert.algorithm}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {cert.expiresAt}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium">
                    <span
                      className={
                        cert.status === 'valid'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : cert.status === 'expiring'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {cert.status === 'valid'
                        ? 'Valid'
                        : cert.status === 'expiring'
                          ? 'Expiring soon'
                          : 'Revoked'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectCert(cert)}
                        aria-label={`Inspect OpenSSL config for ${cert.commonName}`}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Code2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRenewCert(cert.id)}
                        aria-label={`Renew certificate ${cert.commonName}`}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      {cert.status !== 'revoked' && (
                        <button
                          type="button"
                          onClick={() => onRevokeCert(cert.id)}
                          className="px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40 rounded-md"
                        >
                          Revoke
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteCert(cert.id)}
                        aria-label={`Delete certificate ${cert.commonName}`}
                        className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <CodeBlock
        title="scripts/setup-ssl.sh"
        filename="setup-ssl.sh"
        content={generateSslScript(state)}
        maxHeightClass="max-h-[300px]"
      />

      <Modal
        open={modalOpen}
        title="Issue local SSL certificate"
        description="Creates an OpenSSL SAN configuration signed by your SparkStackForge Local CA."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {formError}
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Common name (CN)
            </span>
            <input
              type="text"
              required
              value={cn}
              onChange={(e) => setCn(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Subject alternative names (comma separated)
            </span>
            <input
              type="text"
              value={sansInput}
              onChange={(e) => setSansInput(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Key algorithm
            </span>
            <select
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as KeyAlgorithm)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            >
              <option value="ECDSA-P256">ECDSA P-256 (Recommended)</option>
              <option value="RSA-2048">RSA 2048-bit</option>
              <option value="RSA-4096">RSA 4096-bit</option>
            </select>
          </label>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg"
            >
              Issue certificate
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={inspectCert !== null}
        title={inspectCert ? `${inspectCert.commonName}.cnf` : ''}
        description="OpenSSL X.509 v3 Subject Alternative Name configuration"
        onClose={() => setInspectCert(null)}
        maxWidth="max-w-xl"
      >
        {inspectCert && (
          <CodeBlock
            title={`${inspectCert.commonName}.cnf`}
            filename={`${inspectCert.commonName}.cnf`}
            content={generateOpenSslSanConfig(inspectCert, state.rootCa)}
          />
        )}
      </Modal>
    </div>
  );
}
