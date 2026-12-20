import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Lock,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  downloadTemplateCsv,
  downloadTemplateXlsx,
  parseDelimitedText,
  parseGridToImportRows,
  parseSheetFile,
  type ParsedImportRow,
  type SheetParseResult,
} from '../../utils/sheetImport';

interface TrickSheetImportModalProps {
  open: boolean;
  onClose: () => void;
}

type InputTab = 'file' | 'paste';

export function TrickSheetImportModal({ open, onClose }: TrickSheetImportModalProps) {
  const { categories, bulkImportTricks } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputTab, setInputTab] = useState<InputTab>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [parseResult, setParseResult] = useState<SheetParseResult | null>(null);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(new Set());
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const validRows = useMemo(
    () => (parseResult ? parseResult.rows.filter((r) => r.isValid) : []),
    [parseResult]
  );

  const selectedValidRows = useMemo(
    () => validRows.filter((r) => selectedRowNumbers.has(r.rowNumber)),
    [selectedRowNumbers, validRows]
  );

  const newCategoryNames = useMemo(() => {
    const unique = new Set<string>();
    selectedValidRows.forEach((row) => {
      if (row.isNewCategory) {
        unique.add(row.categoryName.trim());
      }
    });
    return Array.from(unique);
  }, [selectedValidRows]);

  if (!open) return null;

  function applyParseResult(result: SheetParseResult) {
    setParseResult(result);
    const validSet = new Set<number>(
      result.rows.filter((r) => r.isValid).map((r) => r.rowNumber)
    );
    setSelectedRowNumbers(validSet);
  }

  function resetPreview() {
    setFileName(null);
    setParseResult(null);
    setSelectedRowNumbers(new Set());
    setParseError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleFileSelected(file: File) {
    setParseError(null);
    setFileName(file.name);
    try {
      const result = await parseSheetFile(file, categories);
      if (result.rows.length === 0 && result.missingRequiredColumns.length === 0) {
        setParseError('File loaded, but no data rows were found below the header row.');
      }
      applyParseResult(result);
    } catch {
      setParseResult(null);
      setParseError(
        'Failed to read the spreadsheet. Make sure it is a valid .xlsx, .xls, or .csv file.'
      );
    }
  }

  function handleProcessPastedText() {
    setParseError(null);
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setParseError('Paste table rows from Google Sheets or Excel first.');
      return;
    }
    setFileName('Pasted Data (Clipboard)');
    const grid = parseDelimitedText(trimmed);
    const result = parseGridToImportRows(grid, categories);
    if (result.rows.length === 0 && result.missingRequiredColumns.length === 0) {
      setParseError('Header detected, but no trick rows were found below it.');
    }
    applyParseResult(result);
  }

  function toggleRowSelection(row: ParsedImportRow) {
    if (!row.isValid) return;
    setSelectedRowNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(row.rowNumber)) {
        next.delete(row.rowNumber);
      } else {
        next.add(row.rowNumber);
      }
      return next;
    });
  }

  function toggleSelectAllValid() {
    if (selectedValidRows.length === validRows.length) {
      setSelectedRowNumbers(new Set());
    } else {
      setSelectedRowNumbers(new Set(validRows.map((r) => r.rowNumber)));
    }
  }

  async function handleConfirmImport() {
    if (selectedValidRows.length === 0 || importing) return;
    setImporting(true);
    try {
      const result = await bulkImportTricks(
        selectedValidRows.map((row) => ({
          title: row.title,
          categoryName: row.categoryName,
          youtubeUrl: row.youtubeUrl,
          correctAnswer: row.correctAnswer,
          isFree: row.isFree,
          sortOrder: row.sortOrder,
        }))
      );
      if (result.ok) {
        resetPreview();
        setPastedText('');
        onClose();
      }
    } finally {
      setImporting(false);
    }
  }

  function handleClose() {
    if (importing) return;
    onClose();
  }

  const invalidCount = parseResult ? parseResult.rows.length - validRows.length : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-import-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#111217] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="sheet-import-title" className="text-base sm:text-lg font-bold text-zinc-100">
                Bulk Import Tricks from Spreadsheet
              </h2>
              <p className="mt-0.5 text-[13px] text-zinc-400">
                Download the official template, fill in your tricks in Excel or Google Sheets, then upload or paste to import in bulk.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close spreadsheet import modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
          {/* Step 1: Download Template */}
          <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-bold uppercase tracking-wider text-emerald-400">
                  Step 1 · Use the Official Template
                </p>
                <p className="mt-1 text-[13px] text-zinc-400 leading-relaxed">
                  Template columns: <span className="font-mono text-zinc-200">Trick Title</span>,{' '}
                  <span className="font-mono text-zinc-200">Category</span>,{' '}
                  <span className="font-mono text-zinc-200">YouTube URL</span>,{' '}
                  <span className="font-mono text-zinc-200">Correct Answer</span>,{' '}
                  <span className="font-mono text-zinc-200">Free</span> (Yes/No),{' '}
                  <span className="font-mono text-zinc-200">Order</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadTemplateXlsx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Excel Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={downloadTemplateCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#111217] px-3 py-2 text-[13px] font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV Template (.csv)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Step 2: Upload File or Paste from Sheet */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-bold uppercase tracking-wider text-zinc-300">
                Step 2 · Load Spreadsheet Data
              </p>
              <div className="inline-flex rounded-lg border border-zinc-800 bg-[#09090B] p-0.5">
                <button
                  type="button"
                  onClick={() => setInputTab('file')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    inputTab === 'file'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload File (.xlsx / .csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('paste')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    inputTab === 'paste'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste from Google Sheets</span>
                </button>
              </div>
            </div>

            {inputTab === 'file' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleFileSelected(dropped);
                }}
                className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-zinc-800 bg-[#09090B] hover:border-zinc-700'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="sheet-file-input"
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void handleFileSelected(selected);
                  }}
                  className="hidden"
                />
                <Upload className="mx-auto h-7 w-7 text-zinc-400" />
                <p className="mt-2 text-[15px] font-semibold text-zinc-200">
                  {fileName ? `Selected file: ${fileName}` : 'Drag & drop your spreadsheet here'}
                </p>
                <p className="mt-1 text-[13px] text-zinc-400">
                  Supports <span className="font-mono text-zinc-300">.xlsx</span>,{' '}
                  <span className="font-mono text-zinc-300">.xls</span>, and{' '}
                  <span className="font-mono text-zinc-300">.csv</span> exports from Excel or Google Sheets.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg bg-zinc-800 px-4 py-2 text-[13px] font-semibold text-zinc-100 hover:bg-zinc-700 transition-colors"
                  >
                    {fileName ? 'Choose Different File' : 'Choose File from Device'}
                  </button>
                  {parseResult && (
                    <button
                      type="button"
                      onClick={resetPreview}
                      className="rounded-lg border border-zinc-800 px-3 py-2 text-[13px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-[#09090B] p-4">
                <label
                  htmlFor="sheet-paste-textarea"
                  className="block text-[13px] text-zinc-400"
                >
                  Copy (Ctrl+C / Cmd+C) table rows including the header row from Google Sheets or Excel, then paste below:
                </label>
                <textarea
                  id="sheet-paste-textarea"
                  rows={5}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder={`Trick Title\tCategory\tYouTube URL\tCorrect Answer\tFree\nFast Multiplication by 11\tMental Arithmetic\thttps://youtu.be/dQw4w9WgXcQ\t495\tYes`}
                  className="w-full rounded-lg border border-zinc-800 bg-[#111217] p-3 text-[13px] font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-2">
                  {parseResult && (
                    <button
                      type="button"
                      onClick={() => {
                        setPastedText('');
                        resetPreview();
                      }}
                      className="rounded-lg border border-zinc-800 px-3 py-2 text-[13px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleProcessPastedText}
                    className="rounded-lg bg-zinc-800 px-4 py-2 text-[13px] font-semibold text-zinc-100 hover:bg-zinc-700 transition-colors"
                  >
                    Parse Pasted Data
                  </button>
                </div>
              </div>
            )}

            {parseError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{parseError}</span>
              </div>
            )}
          </div>

          {/* Step 3: Preview Table */}
          {parseResult && (
            <div className="space-y-3">
              {parseResult.missingRequiredColumns.length > 0 && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <div>
                    <p className="font-semibold text-rose-200">
                      Required columns were not found in the header row:
                    </p>
                    <p className="mt-0.5">
                      Missing:{' '}
                      <span className="font-mono font-semibold">
                        {parseResult.missingRequiredColumns.join(', ')}
                      </span>
                      . Please use the column names from the official template.
                    </p>
                  </div>
                </div>
              )}

              {/* Summary bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#09090B] px-4 py-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="text-zinc-300">
                    Total Rows: <strong className="text-zinc-100">{parseResult.rows.length}</strong>
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    Valid: {validRows.length}
                  </span>
                  {invalidCount > 0 && (
                    <span className="text-rose-400 font-semibold">
                      Errors: {invalidCount}
                    </span>
                  )}
                  <span className="text-zinc-400">
                    Selected to import: <strong className="text-zinc-100">{selectedValidRows.length}</strong>
                  </span>
                </div>

                {newCategoryNames.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {newCategoryNames.length} new{' '}
                      {newCategoryNames.length === 1 ? 'category' : 'categories'} will be created ({newCategoryNames.join(', ')})
                    </span>
                  </span>
                )}
              </div>

              {parseResult.rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#09090B]">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-[#111217] text-zinc-400">
                        <th className="px-3 py-2.5 w-10">
                          <input
                            type="checkbox"
                            aria-label="Select all valid rows"
                            checked={
                              validRows.length > 0 &&
                              selectedValidRows.length === validRows.length
                            }
                            disabled={validRows.length === 0}
                            onChange={toggleSelectAllValid}
                            className="h-4 w-4 rounded border-zinc-700 accent-emerald-500 cursor-pointer"
                          />
                        </th>
                        <th className="px-2.5 py-2.5">Row</th>
                        <th className="px-3 py-2.5">Trick Title</th>
                        <th className="px-3 py-2.5">Category</th>
                        <th className="px-3 py-2.5">Correct Answer</th>
                        <th className="px-3 py-2.5">Access</th>
                        <th className="px-3 py-2.5">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {parseResult.rows.map((row) => {
                        const checked = selectedRowNumbers.has(row.rowNumber);
                        return (
                          <tr
                            key={row.rowNumber}
                            className={
                              row.isValid
                                ? 'hover:bg-zinc-900/60'
                                : 'bg-rose-950/15 text-zinc-400'
                            }
                          >
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                aria-label={`Select row ${row.rowNumber}`}
                                checked={checked}
                                disabled={!row.isValid}
                                onChange={() => toggleRowSelection(row)}
                                className="h-4 w-4 rounded border-zinc-700 accent-emerald-500 cursor-pointer disabled:opacity-35"
                              />
                            </td>
                            <td className="px-2.5 py-2.5 font-mono text-zinc-400">
                              #{row.rowNumber}
                            </td>
                            <td className="px-3 py-2.5 max-w-[220px]">
                              <p className="font-medium text-zinc-100 truncate">
                                {row.title || <span className="italic text-rose-400">Empty</span>}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-zinc-400 truncate">
                                {row.youtubeUrl || '-'}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {row.categoryName ? (
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-zinc-200">{row.categoryName}</span>
                                  {row.isNewCategory && (
                                    <span className="text-[10px] font-semibold text-amber-400">
                                      + New Category
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="italic text-rose-400">Empty</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-zinc-300 whitespace-nowrap">
                              {row.correctAnswer || <span className="text-zinc-600">-</span>}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {row.isFree ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Free
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-zinc-400">
                                  <Lock className="h-3.5 w-3.5" />
                                  Locked
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {row.isValid ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 whitespace-nowrap">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Ready
                                </span>
                              ) : (
                                <span className="text-rose-400 leading-snug">
                                  {row.errors.join(' · ')}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-[#09090B]/70 px-5 py-4 sm:px-6">
          <p className="text-[13px] text-zinc-400">
            Only checked rows marked <span className="text-emerald-400 font-medium">Ready</span> will be imported.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              disabled={importing}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-[13px] font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmImport()}
              disabled={selectedValidRows.length === 0 || importing}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-[13px] font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>
                {importing
                  ? 'Importing...'
                  : `Import ${selectedValidRows.length} ${selectedValidRows.length === 1 ? 'Trick' : 'Tricks'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
