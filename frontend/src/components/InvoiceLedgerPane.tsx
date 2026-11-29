import { FileText, FileX2, ReceiptText } from 'lucide-react';
import type { ExtractedInvoice, RuleViolation } from '../types/audit';
import { Badge } from './ui/Badge';
import { EmptyState } from './ui/EmptyState';

interface InvoiceLedgerPaneProps {
  invoice: ExtractedInvoice | null;
  violations: RuleViolation[];
  sourceFilename: string;
  loading: boolean;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const TH = 'py-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap';

function InvoiceSkeleton() {
  return (
    <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden" aria-busy="true" aria-label="Loading invoice">
      <div className="px-4 py-3 border-b border-zinc-200 bg-[#FAFAFA] flex justify-between">
        <div className="h-4 w-44 bg-zinc-200 rounded animate-pulse" />
        <div className="h-4 w-20 bg-zinc-200 rounded animate-pulse" />
      </div>
      <div className="p-4 border-b border-zinc-200 grid grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-1.5">
            <div className="h-3 w-20 bg-zinc-200 rounded animate-pulse" />
            <div className="h-4 w-32 bg-zinc-100 rounded animate-pulse" />
          </div>
        ))}
      </div>
      <div className="p-4 space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="h-10 w-full bg-zinc-100 rounded-md animate-pulse" />
        ))}
      </div>
    </section>
  );
}

export function InvoiceLedgerPane({
  invoice,
  violations,
  sourceFilename,
  loading,
}: InvoiceLedgerPaneProps) {
  if (loading) {
    return <InvoiceSkeleton />;
  }

  if (!invoice) {
    return (
      <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
        <EmptyState
          icon={<ReceiptText className="w-9 h-9" strokeWidth={1.5} />}
          title="No Invoice Loaded"
          description="Select a sample scenario in the top bar, upload a supplier PDF, image, or JSON invoice, or drag a file anywhere onto the toolbar to inspect extracted line items and GST compliance checks."
        />
      </section>
    );
  }

  const headerViolations = violations.filter((v) => !v.field_path.startsWith('line_items['));

  return (
    <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
      {/* Top Header Strip */}
      <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between gap-2 bg-[#FAFAFA]">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-zinc-600 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 whitespace-nowrap">
            Extracted Invoice Ledger
          </span>
          {sourceFilename && (
            <span
              className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded-md border border-zinc-200 bg-white text-zinc-600 truncate max-w-[200px]"
              title={sourceFilename}
            >
              {sourceFilename}
            </span>
          )}
          {invoice.is_reverse_charge && (
            <Badge tone="info" mono>
              Reverse Charge
            </Badge>
          )}
        </div>
        <div className="num text-[11px] text-zinc-600 whitespace-nowrap shrink-0" title="Extraction confidence">
          OCR{' '}
          <span className="font-semibold text-[#09090B]">
            {(invoice.extraction_confidence * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Metadata Grid */}
      <div className="p-4 border-b border-zinc-200 grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">
        <div className="min-w-0 col-span-2 lg:col-span-1">
          <div className="label-caps">Supplier</div>
          <div className="text-[13px] font-semibold text-[#09090B] mt-0.5 truncate" title={invoice.supplier_name}>
            {invoice.supplier_name || '—'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="label-caps">Supplier GSTIN</div>
          <div
            className={`font-mono-tabular text-[13px] mt-0.5 whitespace-nowrap truncate ${
              violations.some((v) => v.rule_id === 'GST-R01')
                ? 'text-[#991B1B] font-semibold'
                : 'text-[#09090B]'
            }`}
            title={invoice.supplier_gstin}
          >
            {invoice.supplier_gstin || 'MISSING'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="label-caps">Buyer GSTIN</div>
          <div
            className={`font-mono-tabular text-[13px] mt-0.5 whitespace-nowrap truncate ${
              violations.some((v) => v.rule_id === 'GST-R02')
                ? 'text-[#991B1B] font-semibold'
                : 'text-[#09090B]'
            }`}
            title={invoice.buyer_gstin}
          >
            {invoice.buyer_gstin || 'MISSING'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="label-caps">Invoice No</div>
          <div className="font-mono-tabular text-[13px] text-[#09090B] mt-0.5 whitespace-nowrap truncate" title={invoice.invoice_number}>
            {invoice.invoice_number || '—'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="label-caps">Invoice Date</div>
          <div className="font-mono-tabular text-[13px] text-[#09090B] mt-0.5 whitespace-nowrap">
            {invoice.invoice_date || '—'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="label-caps">Place of Supply</div>
          <div className="font-mono-tabular text-[13px] text-[#09090B] mt-0.5 whitespace-nowrap truncate" title={invoice.place_of_supply}>
            {invoice.place_of_supply || '—'}
          </div>
        </div>
      </div>

      {/* Header-level Inline Diff Pills */}
      {headerViolations.length > 0 && (
        <div className="px-4 py-2.5 border-b border-zinc-200 bg-[#FAFAFA] flex flex-wrap gap-2">
          {headerViolations.map((v, i) => (
            <div
              key={`${v.rule_id}-${i}`}
              className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-md border text-[12px] ${
                v.severity === 'CRITICAL'
                  ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                  : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              <span className="font-mono-tabular font-semibold whitespace-nowrap">[{v.rule_id}]</span>
              <span>
                Expected: <span className="font-mono-tabular">{v.expected_value}</span>
              </span>
              <span className="opacity-40">|</span>
              <span>
                Billed: <span className="font-mono-tabular">{v.actual_value}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Line-Item Ledger Table */}
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full text-left border-collapse">
          <caption className="sr-only">Invoice line items with tax split and violations</caption>
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-zinc-200 bg-[#FAFAFA]">
              <th scope="col" className={`${TH} min-w-[200px]`}>
                Item Description
              </th>
              <th scope="col" className={TH}>
                HSN
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Qty
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Taxable
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Tax Split
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Tax
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Line Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-[13px]">
            {invoice.line_items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[13px] text-zinc-500">
                  <span className="inline-flex items-center gap-2">
                    <FileX2 className="w-4 h-4" aria-hidden="true" />
                    No line items extracted.
                  </span>
                </td>
              </tr>
            ) : (
              invoice.line_items.map((item, idx) => {
                const rowViolations = violations.filter((v) =>
                  v.field_path.startsWith(`line_items[${idx}]`),
                );
                const hasCritical = rowViolations.some((v) => v.severity === 'CRITICAL');
                const hasWarning = rowViolations.some((v) => v.severity === 'WARNING');
                const accentClass = hasCritical
                  ? 'border-l-[3px] border-l-[#991B1B] bg-[#FEF2F2]/40'
                  : hasWarning
                    ? 'border-l-[3px] border-l-[#92400E] bg-[#FFFBEB]/50'
                    : 'border-l-[3px] border-l-transparent';

                return (
                  <tr key={idx} className={`${accentClass} transition-colors duration-150 hover:bg-zinc-50`}>
                    <td className="py-2.5 px-3 align-top min-w-[200px]">
                      <div className="font-medium text-[#09090B]">{item.description}</div>
                      {rowViolations.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {rowViolations.map((rv, rIdx) => (
                            <span
                              key={`${rv.rule_id}-${rIdx}`}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] ${
                                rv.severity === 'CRITICAL'
                                  ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                                  : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                              }`}
                            >
                              <span className="font-mono-tabular font-semibold whitespace-nowrap">
                                {rv.rule_id}
                              </span>
                              <span>
                                Expected: {rv.expected_value} vs Billed: {rv.actual_value}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono-tabular text-zinc-700 whitespace-nowrap">
                      {item.hsn_code || '—'}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono-tabular text-zinc-700 whitespace-nowrap">
                      {item.qty}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono-tabular text-[#09090B] whitespace-nowrap">
                      {formatInr(item.taxable_value)}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono-tabular text-zinc-700 text-[12px] whitespace-nowrap">
                      {item.igst_rate > 0
                        ? `IGST ${item.igst_rate}%`
                        : `${item.cgst_rate}% + ${item.sgst_rate}%`}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono-tabular text-[#09090B] whitespace-nowrap">
                      {formatInr(item.tax_amount)}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono-tabular font-medium text-[#09090B] whitespace-nowrap">
                      {formatInr(item.line_total)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Invoice Totals Footer */}
      <div className="p-4 border-t border-zinc-200 bg-[#FAFAFA] flex flex-col sm:flex-row sm:items-center sm:justify-end gap-4 sm:gap-8">
        <div className="flex items-center justify-between sm:block">
          <div className="label-caps">Subtotal</div>
          <div className="num text-[14px] font-medium text-[#09090B] mt-0.5 whitespace-nowrap">
            {formatInr(invoice.subtotal)}
          </div>
        </div>
        <div className="flex items-center justify-between sm:block">
          <div className="label-caps">Total GST</div>
          <div className="num text-[14px] font-medium text-[#09090B] mt-0.5 whitespace-nowrap">
            {formatInr(invoice.total_tax)}
          </div>
        </div>
        <div className="flex items-center justify-between sm:block sm:border-l sm:border-zinc-200 sm:pl-8">
          <div className="label-caps">Grand Total</div>
          <div className="num text-[17px] font-semibold text-[#09090B] mt-0.5 whitespace-nowrap">
            {formatInr(invoice.grand_total)}
          </div>
        </div>
      </div>
    </section>
  );
}
