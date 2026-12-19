import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MysqlDatabase, MysqlUser, StackState } from '../types/stack';
import {
  generateMysqlConfig,
  generateMysqlInitSql,
} from '../utils/stackGenerators';
import { validateDbIdentifier } from '../utils/validation';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';

interface MysqlViewProps {
  state: StackState;
  onAddDatabase: (db: MysqlDatabase) => void;
  onDeleteDatabase: (id: string) => void;
  onAddUser: (user: MysqlUser) => void;
  onDeleteUser: (id: string) => void;
  onUpdateSettings: (patch: Partial<StackState['mysqlSettings']>) => void;
}

type MysqlTab = 'databases' | 'users' | 'config' | 'sql';

export function MysqlView({
  state,
  onAddDatabase,
  onDeleteDatabase,
  onAddUser,
  onDeleteUser,
  onUpdateSettings,
}: MysqlViewProps) {
  const [tab, setTab] = useState<MysqlTab>('databases');
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);

  const [dbName, setDbName] = useState('');
  const [charset, setCharset] = useState<MysqlDatabase['charset']>('utf8mb4');
  const [collation, setCollation] = useState('utf8mb4_unicode_ci');
  const [dbError, setDbError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [host, setHost] = useState('127.0.0.1');
  const [privileges, setPrivileges] =
    useState<MysqlUser['privileges']>('READ & WRITE');
  const [selectedDb, setSelectedDb] = useState('*');
  const [userError, setUserError] = useState<string | null>(null);

  function handleAddDb(event: React.FormEvent) {
    event.preventDefault();
    const check = validateDbIdentifier(dbName);
    if (!check.valid) {
      setDbError(check.error ?? 'Invalid database name.');
      return;
    }
    const clean = dbName.trim();
    if (state.databases.some((d) => d.name.toLowerCase() === clean.toLowerCase())) {
      setDbError(`Database "${clean}" already exists.`);
      return;
    }
    onAddDatabase({
      id: `db-${Date.now()}`,
      name: clean,
      charset,
      collation,
      sizeMb: 0.1,
      tablesCount: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setDbName('');
    setDbError(null);
    setDbModalOpen(false);
  }

  function handleAddUser(event: React.FormEvent) {
    event.preventDefault();
    const check = validateDbIdentifier(username);
    if (!check.valid) {
      setUserError(check.error ?? 'Invalid username.');
      return;
    }
    onAddUser({
      id: `usr-${Date.now()}`,
      username: username.trim(),
      host: host.trim() || '127.0.0.1',
      databases: [selectedDb],
      privileges,
      authPlugin: 'caching_sha2_password',
    });
    setUsername('');
    setUserError(null);
    setUserModalOpen(false);
  }

  const mysqlService = state.services.find((s) => s.id === 'mysql');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            MySQL server
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Version {mysqlService?.version ?? '8.4.13 LTS'} · Port{' '}
            <span className="font-mono tabular-nums">{mysqlService?.port ?? 3306}</span> ·{' '}
            {state.databases.length} database{state.databases.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDbError(null);
              setDbModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New database
          </button>
          <button
            type="button"
            onClick={() => {
              setUserError(null);
              setUserModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:bg-[#171A21] dark:border-slate-700 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Add user
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="MySQL management tabs"
        className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
      >
        {(
          [
            ['databases', 'Databases'],
            ['users', 'Users & Grants'],
            ['config', 'my.cnf'],
            ['sql', 'Init SQL'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'databases' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Database</th>
                  <th className="py-3 px-4">Charset</th>
                  <th className="py-3 px-4">Collation</th>
                  <th className="py-3 px-4 text-right">Tables</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-5 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {state.databases.map((db) => (
                  <tr
                    key={db.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {db.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {db.charset}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {db.collation}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {db.tablesCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {db.sizeMb.toFixed(1)} MB
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteDatabase(db.id)}
                        aria-label={`Delete database ${db.name}`}
                        className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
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
      )}

      {tab === 'users' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">User</th>
                  <th className="py-3 px-4">Databases</th>
                  <th className="py-3 px-4">Privileges</th>
                  <th className="py-3 px-4">Auth plugin</th>
                  <th className="py-3 px-5 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {state.mysqlUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono text-sm text-slate-900 dark:text-slate-100">
                      {user.username}@{user.host}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {user.databases.join(', ')}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {user.privileges}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {user.authPlugin}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {user.username !== 'root' ? (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(user.id)}
                          aria-label={`Delete MySQL user ${user.username}`}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">System</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Engine parameters
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Bind address
                </span>
                <input
                  type="text"
                  value={state.mysqlSettings.bindAddress}
                  onChange={(e) =>
                    onUpdateSettings({ bindAddress: e.target.value })
                  }
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Max connections
                </span>
                <input
                  type="number"
                  min={10}
                  max={2000}
                  value={state.mysqlSettings.maxConnections}
                  onChange={(e) =>
                    onUpdateSettings({
                      maxConnections: Math.max(10, Number(e.target.value) || 150),
                    })
                  }
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  InnoDB buffer pool (MB)
                </span>
                <select
                  value={state.mysqlSettings.innodbBufferPoolMb}
                  onChange={(e) =>
                    onUpdateSettings({
                      innodbBufferPoolMb: Number(e.target.value),
                    })
                  }
                  className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                >
                  <option value={128}>128 MB</option>
                  <option value={256}>256 MB</option>
                  <option value={512}>512 MB</option>
                  <option value={1024}>1024 MB</option>
                </select>
              </label>
              <label className="flex items-center gap-2.5 self-end py-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={state.mysqlSettings.slowQueryLog}
                  onChange={(e) =>
                    onUpdateSettings({ slowQueryLog: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0A66D6]"
                />
                Enable slow query log
              </label>
            </div>
          </div>
          <CodeBlock
            title="my.cnf"
            filename="my.cnf"
            content={generateMysqlConfig(state)}
          />
        </div>
      )}

      {tab === 'sql' && (
        <CodeBlock
          title="init-mysql.sql"
          filename="init-mysql.sql"
          content={generateMysqlInitSql(state.databases, state.mysqlUsers)}
        />
      )}

      <Modal
        open={dbModalOpen}
        title="Create database"
        description="Adds a schema definition to your local MySQL initialization script."
        onClose={() => setDbModalOpen(false)}
      >
        <form onSubmit={handleAddDb} className="space-y-4">
          {dbError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {dbError}
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Database name
            </span>
            <input
              type="text"
              required
              value={dbName}
              onChange={(e) => setDbName(e.target.value)}
              placeholder="shop_local"
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Character set
              </span>
              <select
                value={charset}
                onChange={(e) => {
                  const val = e.target.value as MysqlDatabase['charset'];
                  setCharset(val);
                  setCollation(
                    val === 'latin1' ? 'latin1_swedish_ci' : `${val}_unicode_ci`
                  );
                }}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="utf8mb4">utf8mb4</option>
                <option value="utf8mb3">utf8mb3</option>
                <option value="latin1">latin1</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Collation
              </span>
              <input
                type="text"
                value={collation}
                onChange={(e) => setCollation(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setDbModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg"
            >
              Create database
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={userModalOpen}
        title="Add MySQL user"
        description="Grants privileges in the exported SQL setup script."
        onClose={() => setUserModalOpen(false)}
      >
        <form onSubmit={handleAddUser} className="space-y-4">
          {userError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {userError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Username
              </span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="shop_user"
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Host
              </span>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Database scope
              </span>
              <select
                value={selectedDb}
                onChange={(e) => setSelectedDb(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="*">All databases (*)</option>
                {state.databases.map((db) => (
                  <option key={db.id} value={db.name}>
                    {db.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Privileges
              </span>
              <select
                value={privileges}
                onChange={(e) =>
                  setPrivileges(e.target.value as MysqlUser['privileges'])
                }
                className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="ALL PRIVILEGES">ALL PRIVILEGES</option>
                <option value="READ & WRITE">READ & WRITE</option>
                <option value="READ ONLY">READ ONLY</option>
              </select>
            </label>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg"
            >
              Add user
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
