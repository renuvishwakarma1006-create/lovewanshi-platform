/** Owner → Excel downloads: each list on its own, or everything in one file. A manager gets the own team's lists. */
import { useState } from 'react';
import { Download, FileSpreadsheet, Loader2, ShieldCheck } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Button, Card } from '@/components/ui';
import { DATASETS, loadNames, loadSheet, type Dataset } from '@/services/exports';
import { api } from '@/services/live';
import { buildWorkbook, downloadBlob } from '@/lib/xlsx';
import { now, toInputDate } from '@/lib/date';
import { publicError } from '@/lib/errors';

export default function Downloads() {
  const { state, toast } = useStore();
  const owner = state.session?.role === 'owner';
  const lists = DATASETS.filter((d) => owner || d.team);
  const [busy, setBusy] = useState('');
  const [step, setStep] = useState(0);
  const run = async (which: Dataset[], name: string, key: string) => {
    setBusy(key); setStep(0);
    const missed: string[] = [];
    try {
      const names = await loadNames();
      const sheets = [];
      for (const d of which) {
        try { sheets.push(await loadSheet(d, names)); } catch (e) { if (which.length === 1) throw e; missed.push(d.label); }
        setStep((n) => n + 1);
      }
      if (!sheets.length) throw new Error('Nothing could be read. Please try again.');
      downloadBlob(buildWorkbook(sheets), `lovewanshi-${name}-${toInputDate(now().toISOString())}.xlsx`);
      void api.log(state.session?.name ?? 'Team', state.session?.role ?? 'system', 'downloaded Excel data:', which.length === 1 ? which[0].label : 'all lists');
      if (missed.length) toast(`Downloaded without: ${missed.join(', ')}`, 'error');
      else toast('Excel file downloaded');
    } catch (e) { toast(publicError(e, 'The file could not be made. Please try again.'), 'error'); } finally { setBusy(''); }
  };
  return (
    <>
      <PageHeader title="Excel downloads" sub={owner ? 'Customer data and every other list of the website, ready for Excel' : 'Your team’s data, ready for Excel'}
        actions={<Button variant="gold" disabled={!!busy} icon={busy === 'all' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} onClick={() => void run(lists, 'all-data', 'all')}>{busy === 'all' ? `Preparing ${step} of ${lists.length}` : 'Download everything'}</Button>} />
      <Card className="mb-5"><p className="flex items-start gap-3 text-sm text-ink-soft"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-navy-700" />These files contain customers’ private details. Keep them on your own computer and do not forward them. Every download is noted in the activity log.</p></Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lists.map((d) => (
          <Card key={d.id}>
            <div className="flex h-full flex-col">
              <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><FileSpreadsheet size={18} /></span><div><h2 className="plain text-base font-semibold">{d.label}</h2><p className="mt-0.5 text-sm text-ink-faint">{d.hint}</p></div></div>
              <div className="mt-4 flex flex-1 items-end"><Button size="sm" variant="outline" disabled={!!busy} aria-label={`Download ${d.label}`} icon={busy === d.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} onClick={() => void run([d], d.id, d.id)}>Download Excel</Button></div>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
