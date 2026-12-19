import {
  Database,
  Download,
  Edit3,
  Play,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MysqlColumn, MysqlDatabase, MysqlTable } from '../types/stack';
import { downloadTextFile } from '../utils/dmgExporter';
import {
  generateTableExportCsv,
  generateTableExportSql,
} from '../utils/stackGenerators';
import { validateDbIdentifier } from '../utils/validation';
import { Modal } from './Modal';

interface MysqlDataExplorerProps {
  databases: MysqlDatabase[];
  tables: MysqlTable[];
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

type ExplorerTab = 'browse' | 'structure' | 'sql';

export function MysqlDataExplorer({
  databases,
  tables,
  onCreateTable,
  onDeleteTable,
  onAddColumn,
  onInsertRow,
  onUpdateRow,
  onDeleteRow,
}: MysqlDataExplorerProps) {
  const [selectedDb, setSelectedDb] = useState<string>(databases[0]?.name ?? '');
  const activeDbName = databases.some((d) => d.name === selectedDb)
    ? selectedDb
    : (databases[0]?.name ?? '');
  const dbTables = useMemo(
    () => tables.filter((t) => t.dbName === activeDbName),
    [tables, activeDbName]
  );
  const [selectedTableId, setSelectedTableId] = useState<string>(
    dbTables[0]?.id ?? tables[0]?.id ?? ''
  );
  const activeTable =
    dbTables.find((t) => t.id === selectedTableId) ?? dbTables[0] ?? null;

  const [subTab, setSubTab] = useState<ExplorerTab>('browse');
  const [rowSearch, setRowSearch] = useState('');

  // Create table modal
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableEngine, setNewTableEngine] = useState<'InnoDB' | 'MyISAM'>('InnoDB');
  const [tableError, setTableError] = useState<string | null>(null);

  // Add column modal
  const [colModalOpen, setColModalOpen] = useState(false);
  const [colName, setColName] = useState('');
  const [colType, setColType] = useState('VARCHAR(190)');
  const [colNullable, setColNullable] = useState(true);
  const [colDefault, setColDefault] = useState('');
  const [colError, setColError] = useState<string | null>(null);

  // Insert / edit row modal
  const [rowModalOpen, setRowModalOpen] = useState(false);
  const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
  const [rowDraft, setRowDraft] = useState<Record<string, string>>({});

  // SQL console
  const [sqlInput, setSqlInput] = useState('SELECT * FROM users;');
  const [sqlResult, setSqlResult] = useState<{
    message: string;
    columns?: string[];
    rows?: Array<Array<string | number | null>>;
    isError?: boolean;
  } | null>(null);

  const filteredRows = useMemo(() => {
    if (!activeTable) {
      return [];
    }
    const q = rowSearch.trim().toLowerCase();
    return activeTable.rows
      .map((row, originalIndex) => ({ row, originalIndex }))
      .filter(({ row }) => {
        if (!q) {
          return true;
        }
        return Object.values(row).some((val) =>
          String(val ?? '').toLowerCase().includes(q)
        );
      });
  }, [activeTable, rowSearch]);

  function openNewRow() {
    if (!activeTable) {
      return;
    }
    const draft: Record<string, string> = {};
    for (const col of activeTable.columns) {
      if (col.key === 'PRI' && col.name === 'id') {
        const maxId = activeTable.rows.reduce((max, r) => {
          const n = Number(r.id);
          return Number.isFinite(n) && n > max ? n : max;
        }, 0);
        draft[col.name] = String(maxId + 1);
      } else {
        draft[col.name] = col.defaultValue ?? '';
      }
    }
    setEditingRowIndex(null);
    setRowDraft(draft);
    setRowModalOpen(true);
  }

  function openEditRow(originalIndex: number, row: Record<string, string | number | null>) {
    if (!activeTable) {
      return;
    }
    const draft: Record<string, string> = {};
    for (const col of activeTable.columns) {
      const val = row[col.name];
      draft[col.name] = val === null || val === undefined ? '' : String(val);
    }
    setEditingRowIndex(originalIndex);
    setRowDraft(draft);
    setRowModalOpen(true);
  }

  function handleSaveRow(event: React.FormEvent) {
    event.preventDefault();
    if (!activeTable) {
      return;
    }
    const nextRow: Record<string, string | number | null> = {};
    for (const col of activeTable.columns) {
      const raw = rowDraft[col.name] ?? '';
      if (raw === '' && col.nullable) {
        nextRow[col.name] = null;
      } else if (/INT|DECIMAL|FLOAT|DOUBLE/i.test(col.type) && raw !== '' && Number.isFinite(Number(raw))) {
        nextRow[col.name] = Number(raw);
      } else {
        nextRow[col.name] = raw;
      }
    }
    if (editingRowIndex !== null) {
      onUpdateRow(activeTable.id, editingRowIndex, nextRow);
    } else {
      onInsertRow(activeTable.id, nextRow);
    }
    setRowModalOpen(false);
  }

  function handleCreateTable(event: React.FormEvent) {
    event.preventDefault();
    const check = validateDbIdentifier(newTableName);
    if (!check.valid) {
      setTableError(check.error ?? 'Invalid table name.');
      return;
    }
    if (!activeDbName) {
      setTableError('Create a database first before adding a table.');
      return;
    }
    const clean = newTableName.trim().toLowerCase();
    if (dbTables.some((t) => t.name.toLowerCase() === clean)) {
      setTableError(`Table "${clean}" already exists in ${activeDbName}.`);
      return;
    }
    const newTbl: MysqlTable = {
      id: `tbl-${Date.now()}`,
      dbName: activeDbName,
      name: clean,
      engine: newTableEngine,
      columns: [
        { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI' },
        { name: 'title', type: 'VARCHAR(180)', nullable: false },
        { name: 'created_at', type: 'TIMESTAMP', nullable: true },
      ],
      rows: [],
    };
    onCreateTable(newTbl);
    setSelectedTableId(newTbl.id);
    setNewTableName('');
    setTableError(null);
    setTableModalOpen(false);
  }

  function handleSaveColumn(event: React.FormEvent) {
    event.preventDefault();
    if (!activeTable) {
      return;
    }
    const check = validateDbIdentifier(colName);
    if (!check.valid) {
      setColError(check.error ?? 'Invalid column name.');
      return;
    }
    const clean = colName.trim().toLowerCase();
    if (activeTable.columns.some((c) => c.name.toLowerCase() === clean)) {
      setColError(`Column "${clean}" already exists.`);
      return;
    }
    onAddColumn(activeTable.id, {
      name: clean,
      type: colType.trim() || 'VARCHAR(190)',
      nullable: colNullable,
      defaultValue: colDefault.trim() || undefined,
    });
    setColName('');
    setColDefault('');
    setColError(null);
    setColModalOpen(false);
  }

  function handleRunSql(event: React.FormEvent) {
    event.preventDefault();
    const query = sqlInput.trim().replace(/;+$/, '').trim();
    if (!query) {
      setSqlResult({ message: 'Enter a SQL query to run.', isError: true });
      return;
    }

    if (/^SHOW\s+TABLES$/i.test(query)) {
      setSqlResult({
        message: `${dbTables.length} table(s) in \`${activeDbName}\`.`,
        columns: ['Table', 'Engine', 'Rows'],
        rows: dbTables.map((t) => [t.name, t.engine, t.rows.length]),
      });
      return;
    }

    const descMatch = query.match(/^(?:DESCRIBE|DESC)\s+`?([a-zA-Z0-9_]+)`?$/i);
    if (descMatch) {
      const target = dbTables.find(
        (t) => t.name.toLowerCase() === descMatch[1].toLowerCase()
      );
      if (!target) {
        setSqlResult({
          message: `Table \`${descMatch[1]}\` not found in \`${activeDbName}\`.`,
          isError: true,
        });
        return;
      }
      setSqlResult({
        message: `Schema for \`${target.name}\` (${target.columns.length} columns).`,
        columns: ['Field', 'Type', 'Null', 'Key', 'Default'],
        rows: target.columns.map((c) => [
          c.name,
          c.type,
          c.nullable ? 'YES' : 'NO',
          c.key ?? '',
          c.defaultValue ?? 'NULL',
        ]),
      });
      return;
    }

    const countMatch = query.match(
      /^SELECT\s+COUNT\(\*\)(?:\s+AS\s+\w+)?\s+FROM\s+`?([a-zA-Z0-9_]+)`?$/i
    );
    if (countMatch) {
      const target = dbTables.find(
        (t) => t.name.toLowerCase() === countMatch[1].toLowerCase()
      );
      if (!target) {
        setSqlResult({
          message: `Table \`${countMatch[1]}\` not found in \`${activeDbName}\`.`,
          isError: true,
        });
        return;
      }
      setSqlResult({
        message: '1 row returned.',
        columns: ['COUNT(*)'],
        rows: [[target.rows.length]],
      });
      return;
    }

    const selectMatch = query.match(
      /^SELECT\s+(.+?)\s+FROM\s+`?([a-zA-Z0-9_]+)`?(?:\s+LIMIT\s+(\d+))?$/i
    );
    if (selectMatch) {
      const colsPart = selectMatch[1].trim();
      const target = dbTables.find(
        (t) => t.name.toLowerCase() === selectMatch[2].toLowerCase()
      );
      if (!target) {
        setSqlResult({
          message: `Table \`${selectMatch[2]}\` not found in \`${activeDbName}\`.`,
          isError: true,
        });
        return;
      }
      const limit = selectMatch[3] ? Math.max(0, Number(selectMatch[3])) : target.rows.length;
      const requestedCols =
        colsPart === '*'
          ? target.columns.map((c) => c.name)
          : colsPart
              .split(',')
              .map((c) => c.replace(/`/g, '').trim())
              .filter(Boolean);
      const sliced = target.rows.slice(0, limit);
      setSqlResult({
        message: `${sliced.length} row(s) returned from \`${target.name}\` (local preview).`,
        columns: requestedCols,
        rows: sliced.map((r) => requestedCols.map((c) => r[c] ?? null)),
      });
      return;
    }

    setSqlResult({
      message:
        'Local GUI preview supports SHOW TABLES, DESCRIBE <table>, SELECT COUNT(*) FROM <table>, and SELECT <cols|*> FROM <table> [LIMIT n]. Use Browse/Structure tabs for row & column edits, or Export SQL for live MySQL.',
      isError: false,
    });
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <aside className="lg:col-span-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Database className="h-3.5 w-3.5 text-[#0A66D6] dark:text-blue-400" />
              Database
            </span>
            <button
              type="button"
              disabled={!activeDbName}
              onClick={() => {
                setTableError(null);
                setTableModalOpen(true);
              }}
              aria-label="Create new table"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0A66D6] hover:bg-[#0A66D6]/10 dark:text-blue-400 rounded-md disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              Table
            </button>
          </div>
          <select
            aria-label="Select database"
            value={activeDbName}
            disabled={databases.length === 0}
            onChange={(e) => {
              const nextDb = e.target.value;
              setSelectedDb(nextDb);
              setSqlResult(null);
              const firstTbl = tables.find((t) => t.dbName === nextDb);
              setSelectedTableId(firstTbl?.id ?? '');
              setSqlInput(firstTbl ? `SELECT * FROM ${firstTbl.name};` : 'SHOW TABLES;');
            }}
            className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171A21] text-slate-900 dark:text-slate-100 disabled:opacity-50"
          >
            {databases.map((db) => (
              <option key={db.id} value={db.name}>
                {db.name}
              </option>
            ))}
          </select>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[380px] overflow-y-auto">
          {dbTables.length === 0 ? (
            <li className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No tables yet in <span className="font-mono">{activeDbName || 'database'}</span>
            </li>
          ) : (
            dbTables.map((tbl) => {
              const active = activeTable?.id === tbl.id;
              return (
                <li
                  key={tbl.id}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors ${
                    active
                      ? 'bg-[#0A66D6]/10 text-[#0A66D6] dark:bg-[#3B82F6]/15 dark:text-blue-400'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTableId(tbl.id);
                      setSqlInput(`SELECT * FROM ${tbl.name};`);
                    }}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left font-mono text-xs"
                  >
                    <Table2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate font-medium">{tbl.name}</span>
                  </button>
                  <span className="font-mono text-[11px] tabular-nums opacity-70 shrink-0">
                    {tbl.rows.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteTable(tbl.id)}
                    aria-label={`Drop table ${tbl.name}`}
                    className="p-1 rounded text-rose-600/70 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </aside>

      <div className="lg:col-span-9 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#171A21] overflow-hidden min-w-0">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12151B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeTable ? `${activeDbName}.${activeTable.name}` : activeDbName || 'No database'}
            </span>
            {activeTable && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {activeTable.engine} · {activeTable.rows.length} rows
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start">
            {(
              [
                ['browse', 'Browse'],
                ['structure', 'Structure'],
                ['sql', 'SQL Console'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#171A21] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {subTab === 'browse' && activeTable && (
          <div className="space-y-0">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={rowSearch}
                  onChange={(e) => setRowSearch(e.target.value)}
                  placeholder="Filter rows..."
                  aria-label="Filter table rows"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={openNewRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] rounded-md"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Insert row
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${activeTable.dbName}-${activeTable.name}.sql`,
                      generateTableExportSql(activeTable)
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md"
                >
                  <Download className="h-3 w-3" />
                  SQL
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${activeTable.dbName}-${activeTable.name}.csv`,
                      generateTableExportCsv(activeTable)
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#12151B]/60 font-mono text-slate-500 dark:text-slate-400">
                    {activeTable.columns.map((col) => (
                      <th key={col.name} className="py-2.5 px-3.5 whitespace-nowrap">
                        {col.name}
                        {col.key === 'PRI' && (
                          <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                            PK
                          </span>
                        )}
                      </th>
                    ))}
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeTable.columns.length + 1}
                        className="py-8 text-center text-slate-500 dark:text-slate-400 font-sans"
                      >
                        No matching rows. Click <strong>Insert row</strong> to add data.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map(({ row, originalIndex }) => (
                      <tr
                        key={originalIndex}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        {activeTable.columns.map((col) => {
                          const val = row[col.name];
                          return (
                            <td
                              key={col.name}
                              className="py-2.5 px-3.5 text-slate-800 dark:text-slate-200 max-w-[200px] truncate"
                            >
                              {val === null || val === undefined ? (
                                <span className="italic text-slate-400">NULL</span>
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRow(originalIndex, row)}
                              aria-label={`Edit row ${originalIndex + 1}`}
                              className="p-1 rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRow(activeTable.id, originalIndex)}
                              aria-label={`Delete row ${originalIndex + 1}`}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'structure' && activeTable && (
          <div>
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTable.columns.length} column(s) · Engine {activeTable.engine}
              </p>
              <button
                type="button"
                onClick={() => {
                  setColError(null);
                  setColModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] rounded-md"
              >
                <Plus className="h-3.5 w-3.5" />
                Add column
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#12151B]/60 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Nullable</th>
                    <th className="py-2.5 px-4">Key</th>
                    <th className="py-2.5 px-4">Default</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono">
                  {activeTable.columns.map((col) => (
                    <tr key={col.name}>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {col.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {col.type}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {col.nullable ? 'YES' : 'NO'}
                      </td>
                      <td className="py-2.5 px-4 text-amber-700 dark:text-amber-400">
                        {col.key ?? '—'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">
                        {col.defaultValue ?? 'NULL'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'sql' && (
          <div className="p-4 space-y-4">
            <form onSubmit={handleRunSql} className="space-y-3">
              <textarea
                rows={4}
                value={sqlInput}
                onChange={(e) => setSqlInput(e.target.value)}
                aria-label="SQL query editor"
                placeholder="SELECT * FROM users LIMIT 10;"
                className="w-full p-3 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setSqlInput('SHOW TABLES;')}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    SHOW TABLES
                  </button>
                  {activeTable && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSqlInput(`DESCRIBE ${activeTable.name};`)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        DESCRIBE
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSqlInput(`SELECT COUNT(*) FROM ${activeTable.name};`)
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        COUNT(*)
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] dark:bg-[#3B82F6] rounded-md"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run query
                </button>
              </div>
            </form>

            {sqlResult && (
              <div className="space-y-2.5">
                <p
                  className={`text-xs font-medium ${
                    sqlResult.isError
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {sqlResult.message}
                </p>
                {sqlResult.columns && sqlResult.rows && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-[#12151B] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          {sqlResult.columns.map((c) => (
                            <th key={c} className="py-2 px-3 whitespace-nowrap">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {sqlResult.rows.map((r, idx) => (
                          <tr key={idx}>
                            {r.map((cell, ci) => (
                              <td
                                key={ci}
                                className="py-2 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap"
                              >
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!activeTable && subTab !== 'sql' && (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Select or create a table to browse and edit rows.
          </div>
        )}
      </div>

      {/* Create Table Modal */}
      <Modal
        open={tableModalOpen}
        title={`Create table in ${activeDbName || 'database'}`}
        description="Creates a starter InnoDB table with id, title, and created_at columns."
        onClose={() => setTableModalOpen(false)}
      >
        <form onSubmit={handleCreateTable} className="space-y-4">
          {tableError && (
            <div role="alert" className="px-3 py-2 text-xs rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {tableError}
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">Table name</span>
            <input
              type="text"
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="orders"
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">Storage engine</span>
            <select
              value={newTableEngine}
              onChange={(e) => setNewTableEngine(e.target.value as 'InnoDB' | 'MyISAM')}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
            >
              <option value="InnoDB">InnoDB (Recommended)</option>
              <option value="MyISAM">MyISAM</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setTableModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] rounded-lg">
              Create table
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Column Modal */}
      <Modal
        open={colModalOpen}
        title={activeTable ? `Add column to ${activeTable.name}` : 'Add column'}
        onClose={() => setColModalOpen(false)}
      >
        <form onSubmit={handleSaveColumn} className="space-y-4">
          {colError && (
            <div role="alert" className="px-3 py-2 text-xs rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {colError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">Column name</span>
              <input
                type="text"
                required
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="phone"
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">Data type</span>
              <input
                type="text"
                required
                value={colType}
                onChange={(e) => setColType(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">Default value (optional)</span>
            <input
              type="text"
              value={colDefault}
              onChange={(e) => setColDefault(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 font-mono text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B]"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={colNullable}
              onChange={(e) => setColNullable(e.target.checked)}
              className="h-4 w-4 accent-[#0A66D6]"
            />
            Allow NULL values
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setColModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] rounded-lg">
              Add column
            </button>
          </div>
        </form>
      </Modal>

      {/* Insert / Edit Row Modal */}
      <Modal
        open={rowModalOpen}
        title={
          editingRowIndex !== null
            ? `Edit row #${editingRowIndex + 1}`
            : `Insert row into ${activeTable?.name ?? ''}`
        }
        onClose={() => setRowModalOpen(false)}
      >
        <form onSubmit={handleSaveRow} className="space-y-3.5">
          {activeTable?.columns.map((col) => (
            <label key={col.name} className="block text-sm">
              <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                {col.name}{' '}
                <span className="text-slate-400 font-normal">({col.type})</span>
              </span>
              <input
                type="text"
                value={rowDraft[col.name] ?? ''}
                onChange={(e) =>
                  setRowDraft((prev) => ({ ...prev, [col.name]: e.target.value }))
                }
                placeholder={col.nullable ? 'NULL' : 'Required'}
                className="mt-1 w-full px-3 py-2 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12151B] text-slate-900 dark:text-slate-100"
              />
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setRowModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#0A66D6] hover:bg-[#0854B3] rounded-lg">
              {editingRowIndex !== null ? 'Save row' : 'Insert row'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
