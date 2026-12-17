import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { Package, Clock, AlertTriangle, CheckCircle2, Eye, X, ArrowRight, FolderKanban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { SectionCard } from '@/components/shared/section-card';
import { TableToolbar } from '@/components/shared/table-toolbar';
import { DataTable, type DataTableColumn } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';

type Status = string;
type Item = { id: number; code: string; description: string; unit: string; requested: number; available: number | null; released: number; issue: string | null };
type Requisition = { code: string; project: string; required: string | null; status: Status; items: Item[]; note: string | null; detail_url: string | null };
const fulfilled = (r: Requisition) => r.status !== 'Cancelled' && r.status !== 'Draft' && r.items.length > 0 && r.items.every(i => i.released >= i.requested);
const blocked = (r: Requisition) => !['Draft', 'Cancelled'].includes(r.status) && (['Unavailable', 'Partially Available', 'Under Review'].includes(r.status) || r.items.some(i => i.issue !== null));
const fmt = (s: string | null) => !s ? 'Not specified' : new Date(`${s}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const panel = 'rounded-xl border bg-card text-card-foreground';
function RequisitionStatus({ status }: { status: Status }) {
    const tone = ['Unavailable', 'Partially Available', 'Under Review'].includes(status)
        ? 'warning' : ['Available', 'Allocated'].includes(status) ? 'success' : 'neutral';
    return <StatusBadge status={status} label={status} tone={tone} />;
}

export default function MaterialRequisitions({ records }: { records: Requisition[] }) {
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('All');
    const [selected, setSelected] = useState<Requisition | null>(null);
    const visible = records.filter(r => `${r.code} ${r.project}`.toLowerCase().includes(search.toLowerCase()) && (filter === 'All' || r.status === filter));
    const metrics = [ { label: 'Total requisitions', value: records.length, icon: Package }, { label: 'Awaiting review', value: records.filter(r => ['Submitted','Under Review'].includes(r.status)).length, icon: Clock }, { label: 'Requires attention', value: records.filter(blocked).length, icon: AlertTriangle }, { label: 'Fully released', value: records.filter(fulfilled).length, icon: CheckCircle2 } ];
    const columns: DataTableColumn<Requisition>[] = [
        {key:'code', header:'Requisition', className:'whitespace-nowrap font-mono text-xs', cell:r=>r.code},
        {key:'project', header:'Project', className:'min-w-[180px] font-medium', cell:r=>r.project},
        {key:'required', header:'Required date', cell:r=>fmt(r.required)},
        {key:'status', header:'Warehouse status', cell:r=><RequisitionStatus status={r.status}/>},
        {key:'released', header:'Released lines', className:'min-w-[110px]', cell:r=>{const released=r.items.filter(i=>i.released>=i.requested).length; return <div><div className="text-xs">{released} / {r.items.length}</div><div className="mt-2 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-600" style={{width:`${r.items.length ? released/r.items.length*100 : 0}%`}}/></div></div>;}},
        {key:'actions', header:'Actions', cell:r=><Button variant="ghost" size="icon" aria-label={`View ${r.code}`} onClick={()=>setSelected(r)}><Eye className="size-4"/></Button>},
    ];
    return <><Head title="Material Requisitions"/><PageContainer>
        <PageHeader eyebrow="Field Operations" title="Material Requisitions" description="Track warehouse fulfillment and project readiness." actions={<Button asChild variant="outline"><Link href="/planner/projects"><FolderKanban className="size-4"/> Open Projects</Link></Button>} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(m => <StatCard key={m.label} title={m.label} value={m.value} icon={m.icon} description="Project requisitions" />)}
        </div>
        <SectionCard title="Fulfillment exceptions" description="Prioritize unresolved material requirements before deployment." noPadding><div className="divide-y">{!records.some(blocked) && <p className="p-4 text-sm text-muted-foreground">No fulfillment exceptions.</p>}{records.filter(blocked).map(r => <div key={r.code} className="flex flex-wrap items-center gap-3 p-4"><div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"><AlertTriangle className="size-4"/></div><div className="min-w-[180px] flex-1"><p className="text-sm font-medium">{r.project}</p><p className="text-xs text-muted-foreground">{r.note || r.items.find(i => i.issue)?.issue || 'Awaiting warehouse review.'}</p></div><span className="text-xs text-muted-foreground">Required {fmt(r.required)}</span><Button size="sm" variant="outline" onClick={() => setSelected(r)}>Review <ArrowRight className="size-3"/></Button></div>)}</div></SectionCard>
        <SectionCard title="Requisition directory" description="All project requests" noPadding actions={<Button asChild variant="outline" size="sm"><Link href="/planner/deployment">Deployment Planner <ArrowRight className="size-4"/></Link></Button>}>
            <TableToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search requisition or project..." filters={<><select aria-label="Requisition status" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filter} onChange={e => setFilter(e.target.value)}>{['All', ...new Set(['Draft','Submitted','Under Review','Partially Available','Unavailable','Available','Allocated','Cancelled', ...records.map(r => r.status)])].map(s => <option key={s}>{s}</option>)}</select>{(search || filter !== 'All') && <Button variant="ghost" size="sm" onClick={() => {setSearch(''); setFilter('All');}}><X size={14}/> Clear</Button>}</>} />
            <DataTable columns={columns} data={visible} rowKey={r => r.code} emptyMessage="No matching requisitions" emptyDescription="Try changing your search or filters." />
            <footer className="border-t px-4 py-3 text-xs text-muted-foreground">Showing {visible.length} of {records.length} requisitions</footer>
        </SectionCard>
        {selected && <div className="fixed inset-0 z-50 flex justify-end bg-black/50"><section role="dialog" aria-modal="true" aria-label="Requisition details" className="flex h-full w-full max-w-3xl flex-col overflow-auto border-l bg-background shadow-xl"><header className="flex items-start justify-between gap-3 border-b p-5"><div><p className="text-xs text-muted-foreground">{selected.code}</p><h2 className="text-xl font-semibold">{selected.project}</h2><p className="mt-2"><RequisitionStatus status={selected.status} /></p></div><Button variant="ghost" size="icon" aria-label="Close details" onClick={() => setSelected(null)}><X className="size-5"/></Button></header><div className="flex-1 space-y-5 p-5"><div className={`${panel} p-4`}><p className="text-xs text-muted-foreground">Warehouse remarks</p><p className="mt-1 text-sm">{selected.note || 'No warehouse remarks.'}</p><p className="mt-3 text-xs text-muted-foreground">Required by {fmt(selected.required)}</p></div><div className={`${panel} overflow-hidden`}><h3 className="border-b p-4 font-semibold">Material breakdown</h3><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-muted/40"><tr>{['Material','Requested','Available','Released'].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{selected.items.map(i => <tr key={i.id}><td className="min-w-[170px] p-3"><p className="font-medium">{i.description}</p><p className="text-muted-foreground">{i.code}</p>{i.issue && <p className="mt-1 text-amber-700 dark:text-amber-300">{i.issue}</p>}</td><td className="p-3">{i.requested} {i.unit}</td><td className="p-3">{i.available === null ? 'Not confirmed' : `${i.available} ${i.unit}`}</td><td className="p-3">{i.released} {i.unit}</td></tr>)}</tbody></table></div></div><div className="rounded-lg border p-4"><h3 className="font-semibold">Deployment dependency</h3><p className="mt-2 text-sm text-muted-foreground">{fulfilled(selected) ? 'This requisition is fully released. Project-wide BOM fulfillment and other holds must still be checked before deployment.' : 'Material fulfillment is incomplete. Deployment eligibility cannot be established from this requisition.'}</p></div></div><footer className="flex justify-end gap-2 border-t p-4"><Button variant="outline" onClick={() => setSelected(null)}>Close</Button><Button asChild><Link href={selected.detail_url ?? "/planner/projects"}>{selected.detail_url ? "Open requisition" : "Open project directory"}</Link></Button></footer></section></div>}
    </PageContainer></>;
}
