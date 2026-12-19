import { Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DnsRecord, DnsRecordType, StackState } from '../types/stack';
import { generateDnsmasqConfig, generateResolverFile } from '../utils/stackGenerators';
import { validateDnsValue, validateDomain } from '../utils/validation';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface DnsViewProps {
  state: StackState;
  onAddRecord: (record: DnsRecord) => void;
  onToggleRecord: (id: string) => void;
  onDeleteRecord: (id: string) => void;
  onUpdateSettings: (patch: Partial<StackState['dnsSettings']>) => void;
}

const RECORD_TYPES: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'];

export function DnsView({
  state,
  onAddRecord,
  onToggleRecord,
  onDeleteRecord,
  onUpdateSettings,
}: DnsViewProps) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | DnsRecordType>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [host, setHost] = useState('');
  const [type, setType] = useState<DnsRecordType>('A');
  const [value, setValue] = useState('127.0.0.1');
  const [ttl, setTtl] = useState('60');
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = state.dnsRecords.filter((rec) => {
    const matchesType = filterType === 'all' || rec.type === filterType;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      rec.host.toLowerCase().includes(q) ||
      rec.value.toLowerCase().includes(q) ||
      rec.comment.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  function openModal() {
    setHost(`dev.${state.dnsSettings.tld}`);
    setType('A');
    setValue('127.0.0.1');
    setTtl('60');
    setComment('');
    setFormError(null);
    setModalOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const hostCheck = validateDomain(host, true);
    if (!hostCheck.valid) {
      setFormError(hostCheck.error ?? 'Invalid hostname.');
      return;
    }
    const valCheck = validateDnsValue(type, value);
    if (!valCheck.valid) {
      setFormError(valCheck.error ?? 'Invalid record value.');
      return;
    }
    const parsedTtl = Number(ttl);
    if (!Number.isInteger(parsedTtl) || parsedTtl < 1) {
      setFormError('TTL must be a positive integer.');
      return;
    }

    onAddRecord({
      id: `dns-${Date.now()}`,
      host: host.trim().toLowerCase(),
      type,
      value: value.trim(),
      ttl: parsedTtl,
      enabled: true,
      comment: comment.trim() || 'Local custom DNS record',
    });
    setModalOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            DNS resolver
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Wildcard <span className="font-mono">.{state.dnsSettings.tld}</span> resolution via dnsmasq and macOS <span className="font-mono">/etc/resolver</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add DNS record
        </button>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5">
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Local development TLD
          </span>
          <input
            type="text"
            value={state.dnsSettings.tld}
            onChange={(e) =>
              onUpdateSettings({
                tld: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'test',
              })
            }
            className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Listen address
          </span>
          <input
            type="text"
            value={state.dnsSettings.listenAddress}
            onChange={(e) => onUpdateSettings({ listenAddress: e.target.value })}
            className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
          />
        </label>
        <div className="flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Wildcard routing
          </span>
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 py-2">
            <input
              type="checkbox"
              checked={state.dnsSettings.wildcardEnabled}
              onChange={(e) =>
                onUpdateSettings({ wildcardEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[#0A66D6]"
            />
            Resolve *.{state.dnsSettings.tld} to 127.0.0.1
          </label>
        </div>
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search host or value..."
            aria-label="Search DNS records"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start">
          {(['all', ...RECORD_TYPES] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterType === t
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t === 'all' ? 'All' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5">Host</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Value</th>
                <th className="py-3 px-4 text-right">TTL</th>
                <th className="py-3 px-4">Enabled</th>
                <th className="py-3 px-5 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {filtered.map((rec) => (
                <tr
                  key={rec.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 px-5">
                    <div className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                      {rec.host}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {rec.comment}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {rec.type}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 max-w-[260px] truncate">
                    {rec.value}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {rec.ttl}s
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rec.enabled}
                      aria-label={`Toggle DNS record ${rec.host}`}
                      onClick={() => onToggleRecord(rec.id)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        rec.enabled
                          ? 'bg-[#0A66D6] dark:bg-[#3B82F6]'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          rec.enabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Delete DNS record ${rec.host}`}
                      className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <CodeBlock
            title="dnsmasq.conf"
            filename="dnsmasq.conf"
            content={generateDnsmasqConfig(state)}
            maxHeightClass="max-h-[300px]"
          />
        </div>
        <CodeBlock
          title={`/etc/resolver/${state.dnsSettings.tld}`}
          filename={`resolver-${state.dnsSettings.tld}`}
          content={generateResolverFile(state)}
          maxHeightClass="max-h-[300px]"
        />
      </div>

      <Modal
        open={modalOpen}
        title="Add DNS record"
        description="New records compile immediately into dnsmasq.conf."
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Hostname
              </span>
              <input
                type="text"
                required
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Type
              </span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as DnsRecordType)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                {RECORD_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Value
              </span>
              <input
                type="text"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={type === 'A' ? '127.0.0.1' : type === 'MX' ? '10 mail.test' : ''}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                TTL (sec)
              </span>
              <input
                type="number"
                min={1}
                value={ttl}
                onChange={(e) => setTtl(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Note
            </span>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional description"
              className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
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
              Add record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
