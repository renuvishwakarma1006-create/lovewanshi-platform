/** "Download Excel" above a list: exactly the rows shown after filtering, with every detail. For the owner and managers. */
import { useState } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { Button } from '@/components/ui';
import { publicError } from '@/lib/errors';

export function ExcelButton({ list, ids }: { list: 'enquiries' | 'customers' | 'sales' | 'reminders'; /** database ids of the rows shown */ ids: string[] }) {
  const { state, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const role = state.session?.role;
  if (role !== 'owner' && role !== 'manager') return null;
  const run = async () => {
    setBusy(true);
    try {
      const { DATASETS, downloadExcel } = await import('@/services/exports'); // fetched only when someone asks for a file
      await downloadExcel(DATASETS.filter((d) => d.id === list), list, { name: state.session?.name ?? 'Team', role }, { only: ids });
      toast('Excel file downloaded');
    } catch (e) { toast(publicError(e, 'The file could not be made. Please try again.'), 'error'); } finally { setBusy(false); }
  };
  return <Button variant="outline" size="md" disabled={busy || !ids.length} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />} onClick={() => void run()} title="The list as shown now, with all details">Download Excel</Button>;
}
