import { CheckCircle2, Eye, EyeOff, KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  MysqlColumn,
  MysqlDatabase,
  MysqlTable,
  MysqlUser,
  StackState,
} from '../types/stack';
import {
  generateMysqlConfig,
  generateMysqlInitSql,
  generateMysqlResetPasswordSql,
  generateMysqlRootRecoveryScript,
} from '../utils/stackGenerators';
import { validateDbIdentifier, validatePasswordStrength } from '../utils/validation';
import { CodeBlock } from './CodeBlock';
import { Modal } from './Modal';
import { MysqlDataExplorer } from './MysqlDataExplorer';

interface MysqlViewProps {
  state: StackState;
  onAddDatabase: (db: MysqlDatabase) => void;
  onDeleteDatabase: (id: string) => void;
  onAddUser: (user: MysqlUser) => void;
  onResetUserPassword: (id: string, authPlugin: MysqlUser['authPlugin']) => void;
  onDeleteUser: (id: string) => void;
  onUpdateSettings: (patch: Partial<StackState['mysqlSettings']>) => void;
  onCreateTable: (table: MysqlTable) => void;
  onDeleteTable: (tableId: string) => void;
  onAddColumn: (tableId: string, column: MysqlColumn) => void;
  onInsertRow: (tableId: string, row: Record<string, string | number | null>) => void;
  onUpdateRow: (
    tableId: string,
    rowIndex: number,
    row: Record<string, string | number | null>
  ) => void;
  onDeleteRow: (tableId: string, rowIndex: number) => void;
}

type MysqlTab = 'explorer' | 'databases' | 'users' | 'config' | 'sql';

function generateStrongPassword(length = 20): string {
  const alphabet =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function MysqlView({
  state,
  onAddDatabase,
  onDeleteDatabase,
  onAddUser,
  onResetUserPassword,
  onDeleteUser,
  onUpdateSettings,
  onCreateTable,
  onDeleteTable,
  onAddColumn,
  onInsertRow,
  onUpdateRow,
  onDeleteRow,
}: MysqlViewProps) {
  const [tab, setTab] = useState<MysqlTab>('explorer');
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<MysqlUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetPlugin, setResetPlugin] =
    useState<MysqlUser['authPlugin']>('caching_sha2_password');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSqlPreview, setResetSqlPreview] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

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
    const cleanUser = username.trim();
    const cleanHost = host.trim() || '127.0.0.1';
    if (
      cleanHost.length > 253 ||
      /[\r\n\0'"`\s;]/.test(cleanHost) ||
      !/^[a-zA-Z0-9._:%-]+$/.test(cleanHost)
    ) {
      setUserError('Host must be localhost, %, an IP address, or a valid hostname.');
      return;
    }
    if (
      state.mysqlUsers.some(
        (u) =>
          u.username.toLowerCase() === cleanUser.toLowerCase() &&
          u.host.toLowerCase() === cleanHost.toLowerCase()
      )
    ) {
      setUserError(`User "${cleanUser}@${cleanHost}" already exists.`);
      return;
    }
    onAddUser({
      id: `usr-${Date.now()}`,
      username: cleanUser,
      host: cleanHost,
      databases: [selectedDb],
      privileges,
      authPlugin: 'caching_sha2_password',
    });
    setUsername('');
    setUserError(null);
    setUserModalOpen(false);
  }

  function openResetModal(user: MysqlUser) {
    setResetTarget(user);
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setResetPlugin(user.authPlugin);
    setResetError(null);
    setResetSqlPreview(null);
  }

  function closeResetModal() {
    setResetTarget(null);
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setResetError(null);
    setResetSqlPreview(null);
  }

  function handleResetSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }
    const check = validatePasswordStrength(newPassword);
    if (!check.valid) {
      setResetError(check.error ?? 'Weak password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }
    const sql = generateMysqlResetPasswordSql(
      resetTarget.username,
      resetTarget.host,
      newPassword,
      resetPlugin
    );
    onResetUserPassword(resetTarget.id, resetPlugin);
    setResetSqlPreview(sql);
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setResetNotice(
      `Reset SQL prepared for ${resetTarget.username}@${resetTarget.host} (plaintext password is never persisted).`
    );
    setResetError(null);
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
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
      >
        {(
          [
            ['explorer', 'Data Explorer'],
            ['databases', 'Databases'],
            ['users', 'Users & Reset'],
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

      {tab === 'explorer' && (
        <MysqlDataExplorer
          databases={state.databases}
          tables={state.mysqlTables}
          onCreateTable={onCreateTable}
          onDeleteTable={onDeleteTable}
          onAddColumn={onAddColumn}
          onInsertRow={onInsertRow}
          onUpdateRow={onUpdateRow}
          onDeleteRow={onDeleteRow}
        />
      )}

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
        <div className="space-y-5">
          {resetNotice && (
            <div
              role="status"
              className="flex items-center gap-2 px-4 py-3 text-xs rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{resetNotice}</span>
            </div>
          )}

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-4">Databases</th>
                    <th className="py-3 px-4">Privileges</th>
                    <th className="py-3 px-4">Auth plugin</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                  {state.mysqlUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-sm text-slate-900 dark:text-slate-100">
                        <div>
                          {user.username}@{user.host}
                        </div>
                        {user.lastPasswordReset && (
                          <div className="text-[11px] font-sans text-slate-400">
                            Reset {user.lastPasswordReset}
                          </div>
                        )}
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
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openResetModal(user)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset password
                          </button>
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
                            <span className="text-xs text-slate-400 px-1">System</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <CodeBlock
            title="scripts/mysql-reset-root.sh (Forgotten macOS root password recovery)"
            filename="mysql-reset-root.sh"
            content={generateMysqlRootRecoveryScript()}
            maxHeightClass="max-h-[280px]"
          />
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

      <Modal
        open={resetTarget !== null}
        title={
          resetTarget
            ? `Reset password for ${resetTarget.username}@${resetTarget.host}`
            : 'Reset MySQL password'
        }
        description="Generates an ephemeral ALTER USER SQL statement. Passwords are never saved in browser storage."
        onClose={closeResetModal}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleResetSubmit} className="space-y-4">
          {resetError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {resetError}
            </div>
          )}
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="flex items-center justify-between font-medium text-slate-700 dark:text-slate-300">
                New password
                <button
                  type="button"
                  onClick={() => {
                    const generated = generateStrongPassword();
                    setNewPassword(generated);
                    setConfirmPassword(generated);
                    setShowPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0A66D6] dark:text-blue-400 hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate strong
                </button>
              </span>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-3 pr-10 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1.5 absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Confirm password
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Authentication plugin
              </span>
              <select
                value={resetPlugin}
                onChange={(e) =>
                  setResetPlugin(e.target.value as MysqlUser['authPlugin'])
                }
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              >
                <option value="caching_sha2_password">
                  caching_sha2_password (MySQL 8.4 LTS default)
                </option>
                <option value="mysql_native_password">
                  mysql_native_password (legacy compatibility)
                </option>
              </select>
            </label>
          </div>

          {resetSqlPreview && (
            <CodeBlock
              title="Run in MySQL client to apply"
              filename={`reset-${resetTarget?.username ?? 'user'}.sql`}
              content={resetSqlPreview}
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={closeResetModal}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Close
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] rounded-lg"
            >
              Generate reset SQL
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
