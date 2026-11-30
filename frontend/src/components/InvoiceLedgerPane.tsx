import { useEffect, useRef } from 'react';
import { FileText } from 'lucide-react';
import type { ExtractedInvoice, RuleViolation } from '../types/audit';

interface InvoiceLedgerPaneProps {
  invoice: ExtractedInvoice | null;
  violations: RuleViolation[];
  sourceFilename: string;
  loading: boolean;
  highlightedField: string | null;
  selectedViolationKey: string | null;
  onSelectViolation: (violationKey: string, fieldPath: string) => void;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const makeViolationKey = (v: RuleViolation) => `${v.rule_id}::${v.field_path}`;

function getLineIndex(fieldPath: string | null): number | null {
  if (!fieldPath) return null;
  const m = fieldPath.match(/^line_items\[(\d+)\]/);
  return m ? Number(m[1]) : null;
}

export function InvoiceLedgerPane({
  invoice,
  violations,
  sourceFilename,
  loading,
  highlightedField,
  selectedViolationKey,
  onSelectViolation,
}: InvoiceLedgerPaneProps) {
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});
  const headerRef = useRef<HTMLDivElement | null>(null);

  const highlightedLineIdx = getLineIndex(highlightedField);

  useEffect(() => {
    if (highlightedLineIdx !== null) {
      rowRefs.current[highlightedLineIdx]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    } else if (highlightedField) {
      headerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [highlightedField, highlightedLineIdx]);

  if (loading) {
    return (
      <section className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden animate-pulse">
        <div className="px-4 py-3 border-b border-zinc-800 bg-zinc-950/60 flex justify-between">
          <div className="h-4 w-44 bg-zinc-800 rounded" />
          <div className="h-4 w-20 bg-zinc-800 rounded" />
        </div>
        <div className="p-4 border-b border-zinc-800 grid grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="h-3 w-20 bg-zinc-800 rounded" />
              <div className="h-4 w-32 bg-zinc-800/70 rounded" />
            </div>
          ))}
        </div>
        <div className="p-4 space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-10 w-full bg-zinc-800/60 rounded" />
          ))}
        </div>
      </section>
    );
  }

  if (!invoice) {
    return (
      <section className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-6 flex flex-col items-center justify-center min-h-[420px] text-center">
        <FileText className="w-8 h-8 text-zinc-500 mb-3" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-zinc-100">No Invoice Loaded</h2>
        <p className="text-[13px] text-zinc-400 mt-1 max-w-sm">
          Select a sample scenario or upload a supplier PDF, image, or JSON invoice to inspect
          extracted line items and GST compliance checks.
        </p>
      </section>
    );
  }

  const headerViolations = violations.filter((v) => !v.field_path.startsWith('line_items['));

  return (
    <section className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg overflow-hidden">
      {/* Top Header Strip */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2 bg-zinc-950/70">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 whitespace-nowrap">
            Extracted Invoice Ledger
          </span>
          {sourceFilename && (
            <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-900 text-zinc-300 truncate">
              {sourceFilename}
            </span>
          )}
        </div>
        <div className="font-mono-tabular text-[11px] text-zinc-400 whitespace-nowrap shrink-0">
          OCR Conf:{' '}
          <span className="font-semibold text-zinc-100">
            {(invoice.extraction_confidence * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Metadata Grid */}
      <div
        ref={headerRef}
        className="p-4 border-b border-zinc-800 grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3"
      >
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Supplier
          </div>
          <div className="text-[13px] font-semibold text-zinc-100 mt-0.5 truncate">
            {invoice.supplier_name || '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Supplier GSTIN
          </div>
          <div
            className={`font-mono-tabular text-[13px] mt-0.5 whitespace-nowrap rounded px-1 -mx-1 transition-colors ${
              highlightedField === 'supplier_gstin' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            } ${
              violations.some((v) => v.rule_id === 'GST-R01')
                ? 'text-rose-400 font-semibold'
                : 'text-zinc-100'
            }`}
          >
            {invoice.supplier_gstin || 'MISSING'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Buyer GSTIN
          </div>
          <div
            className={`font-mono-tabular text-[13px] mt-0.5 whitespace-nowrap rounded px-1 -mx-1 transition-colors ${
              highlightedField === 'buyer_gstin' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            } ${
              violations.some((v) => v.rule_id === 'GST-R02')
                ? 'text-rose-400 font-semibold'
                : 'text-zinc-100'
            }`}
          >
            {invoice.buyer_gstin || 'MISSING'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Invoice No
          </div>
          <div
            className={`font-mono-tabular text-[13px] text-zinc-100 mt-0.5 whitespace-nowrap rounded px-1 -mx-1 ${
              highlightedField === 'invoice_number' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            }`}
          >
            {invoice.invoice_number || '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Invoice Date
          </div>
          <div
            className={`font-mono-tabular text-[13px] text-zinc-100 mt-0.5 whitespace-nowrap rounded px-1 -mx-1 ${
              highlightedField === 'invoice_date' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            }`}
          >
            {invoice.invoice_date || '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Place of Supply
          </div>
          <div className="font-mono-tabular text-[13px] text-zinc-100 mt-0.5 whitespace-nowrap">
            {invoice.place_of_supply || '—'}
          </div>
        </div>
      </div>

      {/* Header-level Clickable Diff Pills */}
      {headerViolations.length > 0 && (
        <div className="px-4 py-2.5 border-b border-zinc-800 bg-zinc-950/60 flex flex-wrap gap-2">
          {headerViolations.map((v, i) => {
            const vKey = makeViolationKey(v);
            const isSelected = selectedViolationKey === vKey;
            return (
              <button
                key={`${vKey}-${i}`}
                type="button"
                onClick={() => onSelectViolation(vKey, v.field_path)}
                className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] text-left transition-all duration-150 ${
                  v.severity === 'CRITICAL'
                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/30 hover:border-rose-400/60'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:border-amber-400/60'
                } ${isSelected ? 'ring-1 ring-sky-400' : ''}`}
              >
                <span className="font-mono-tabular font-semibold whitespace-nowrap">
                  [{v.rule_id}]
                </span>
                <span>
                  Expected: <span className="font-mono-tabular">{v.expected_value}</span>
                </span>
                <span className="opacity-50">|</span>
                <span>
                  Billed: <span className="font-mono-tabular">{v.actual_value}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Line-Item Ledger Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-950/70">
              <th className="py-2 px-3 min-w-[200px] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Item Description
              </th>
              <th className="py-2 px-2.5 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                HSN
              </th>
              <th className="py-2 px-2.5 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Qty
              </th>
              <th className="py-2 px-2.5 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Taxable
              </th>
              <th className="py-2 px-2.5 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Tax Split
              </th>
              <th className="py-2 px-2.5 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Tax
              </th>
              <th className="py-2 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Line Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 text-[13px]">
            {invoice.line_items.map((item, idx) => {
              const rowViolations = violations.filter((v) =>
                v.field_path.startsWith(`line_items[${idx}]`),
              );
              const hasCritical = rowViolations.some((v) => v.severity === 'CRITICAL');
              const hasWarning = rowViolations.some((v) => v.severity === 'WARNING');
              const isRowHighlighted =
                highlightedLineIdx === idx ||
                rowViolations.some((rv) => makeViolationKey(rv) === selectedViolationKey);

              const accentClass = hasCritical
                ? 'border-l-[3px] border-l-rose-500 bg-rose-500/5'
                : hasWarning
                  ? 'border-l-[3px] border-l-amber-500 bg-amber-500/5'
                  : 'border-l-[3px] border-l-transparent';

              return (
                <tr
                  key={idx}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  onClick={() => {
                    if (rowViolations.length > 0) {
                      const first = rowViolations[0];
                      onSelectViolation(makeViolationKey(first), first.field_path);
                    }
                  }}
                  className={`${accentClass} ${
                    rowViolations.length > 0 ? 'cursor-pointer hover:bg-zinc-800/50' : ''
                  } ${
                    isRowHighlighted ? 'ring-1 ring-inset ring-sky-400/70 bg-sky-500/10' : ''
                  } transition-all duration-150`}
                >
                  <td className="py-2.5 px-3 align-top min-w-[200px]">
                    <div className="font-medium text-zinc-100">{item.description}</div>
                    {rowViolations.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {rowViolations.map((rv, rIdx) => {
                          const rvKey = makeViolationKey(rv);
                          const isRvSelected = selectedViolationKey === rvKey;
                          return (
                            <button
                              key={`${rvKey}-${rIdx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectViolation(rvKey, rv.field_path);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] text-left transition-all ${
                                rv.severity === 'CRITICAL'
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30 hover:border-rose-400/60'
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:border-amber-400/60'
                              } ${isRvSelected ? 'ring-1 ring-sky-400' : ''}`}
                            >
                              <span className="font-mono-tabular font-semibold whitespace-nowrap">
                                {rv.rule_id}
                              </span>
                              <span>
                                Expected: {rv.expected_value} vs Billed: {rv.actual_value}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 align-top font-mono-tabular text-zinc-300 whitespace-nowrap">
                    {item.hsn_code || '—'}
                  </td>
                  <td className="py-2.5 px-2.5 align-top text-right font-mono-tabular text-zinc-300 whitespace-nowrap">
                    {item.qty}
                  </td>
                  <td className="py-2.5 px-2.5 align-top text-right font-mono-tabular text-zinc-100 whitespace-nowrap">
                    {formatInr(item.taxable_value)}
                  </td>
                  <td className="py-2.5 px-2.5 align-top text-right font-mono-tabular text-zinc-300 text-[12px] whitespace-nowrap">
                    {item.igst_rate > 0
                      ? `IGST ${item.igst_rate}%`
                      : `${item.cgst_rate}% + ${item.sgst_rate}%`}
                  </td>
                  <td className="py-2.5 px-2.5 align-top text-right font-mono-tabular text-zinc-100 whitespace-nowrap">
                    {formatInr(item.tax_amount)}
                  </td>
                  <td className="py-2.5 px-3 align-top text-right font-mono-tabular font-medium text-zinc-100 whitespace-nowrap">
                    {formatInr(item.line_total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Invoice Totals Footer */}
      <div className="p-4 border-t border-zinc-800 bg-zinc-950/70 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-4 sm:gap-8">
        <div className="flex items-center justify-between sm:block">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Subtotal
          </div>
          <div
            className={`font-mono-tabular text-[14px] font-medium text-zinc-100 mt-0.5 whitespace-nowrap rounded px-1 -mx-1 ${
              highlightedField === 'subtotal' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            }`}
          >
            {formatInr(invoice.subtotal)}
          </div>
        </div>
        <div className="flex items-center justify-between sm:block">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total GST
          </div>
          <div
            className={`font-mono-tabular text-[14px] font-medium text-zinc-100 mt-0.5 whitespace-nowrap rounded px-1 -mx-1 ${
              highlightedField === 'total_tax' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            }`}
          >
            {formatInr(invoice.total_tax)}
          </div>
        </div>
        <div className="flex items-center justify-between sm:block">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Grand Total
          </div>
          <div
            className={`font-mono-tabular text-[16px] font-semibold text-zinc-100 mt-0.5 whitespace-nowrap rounded px-1 -mx-1 ${
              highlightedField === 'grand_total' ? 'ring-1 ring-sky-400 bg-sky-500/10' : ''
            }`}
          >
            {formatInr(invoice.grand_total)}
          </div>
        </div>
      </div>
    </section>
  );
}
