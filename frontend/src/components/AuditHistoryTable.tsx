import { ArrowUpRight, Inbox } from 'lucide-react';
import type { AuditHistoryItem } from '../types/audit';
import { Badge, verdictTone } from './ui/Badge';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';

interface AuditHistoryTableProps {
  audits: AuditHistoryItem[];
  onInspect: (auditId: string) => void;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatTimestamp = (iso: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 19);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

const TH = 'py-2.5 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap';
const TD = 'py-2.5 px-3 text-[13px]';

export function AuditHistoryTable({ audits, onInspect }: AuditHistoryTableProps) {
  return (
    <div className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full text-left border-collapse">
          <caption className="sr-only">
            Persisted audit runs. Select Inspect to view line items and statutory citations.
          </caption>
          <thead>
            <tr className="border-b border-zinc-200 bg-[#FAFAFA]">
              <th scope="col" className={TH}>
                Time
              </th>
              <th scope="col" className={TH}>
                Audit ID
              </th>
              <th scope="col" className={TH}>
                Invoice No
              </th>
              <th scope="col" className={`${TH} min-w-[200px]`}>
                Supplier
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Grand Total
              </th>
              <th scope="col" className={`${TH} text-right`}>
                ITC Risk
              </th>
              <th scope="col" className={TH}>
                Verdict
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {audits.map((item) => (
              <tr
                key={item.audit_id}
                className="hover:bg-zinc-50 transition-colors duration-150"
              >
                <td className={`${TD} font-mono-tabular text-[12px] text-zinc-500 whitespace-nowrap`}>
                  {formatTimestamp(item.created_at)}
                </td>
                <td
                  className={`${TD} font-mono-tabular text-[12px] font-medium text-[#09090B] whitespace-nowrap`}
                  title={item.audit_id}
                >
                  {item.audit_id.slice(0, 12)}
                </td>
                <td className={`${TD} font-mono-tabular text-zinc-700 whitespace-nowrap`}>
                  {item.invoice_number || '—'}
                </td>
                <td className={`${TD} text-[#09090B] min-w-[200px] max-w-[260px]`}>
                  <div className="truncate" title={item.supplier_name}>
                    {item.supplier_name || '—'}
                  </div>
                  {item.source_filename && (
                    <div className="text-[11px] text-zinc-500 truncate" title={item.source_filename}>
                      {item.source_filename}
                    </div>
                  )}
                </td>
                <td className={`${TD} text-right font-mono-tabular text-[#09090B] whitespace-nowrap`}>
                  {formatInr(item.grand_total)}
                </td>
                <td className={`${TD} text-right font-mono-tabular whitespace-nowrap ${
                  item.total_risk_inr > 0 ? 'text-[#991B1B] font-medium' : 'text-zinc-500'
                }`}>
                  {formatInr(item.total_risk_inr)}
                </td>
                <td className={`${TD} whitespace-nowrap`}>
                  <Badge tone={verdictTone(item.verdict)} mono>
                    {item.verdict}
                  </Badge>
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onInspect(item.audit_id)}
                    iconRight={<ArrowUpRight className="w-3.5 h-3.5" />}
                    aria-label={`Inspect audit ${item.audit_id}`}
                  >
                    Inspect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {audits.length === 0 && (
        <EmptyState
          icon={<Inbox className="w-8 h-8" strokeWidth={1.5} />}
          title="No audits yet"
          description="Run a sample audit or upload an invoice to see persisted results here. Every audit is saved to the local SQLite ledger."
        />
      )}
    </div>
  );
}
