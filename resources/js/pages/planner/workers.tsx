import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { Plus, Search, Eye, Pencil, Ban, RotateCcw, RefreshCw, Users, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toPng } from 'html-to-image';
import { LayoutGrid, List, Printer, Download, UserRound, ContactRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Worker = { photo_url?: string | null; company?: string | null; mobile_number?: string | null; emergency_first_name?: string | null; emergency_middle_name?: string | null; emergency_last_name?: string | null; emergency_contact_number?: string | null; emergency_relationship?: string | null; qr_token?: string | null; id: number; worker_code: string; first_name: string; middle_name: string | null; last_name: string; full_name: string; contact_number: string | null; position: string; is_active: boolean; deployments_count: number };
type Filters = { position: string; company: string; search: string; status: string; per_page: number };
type Props = { positions: string[]; companies: string[]; workers: { data: Worker[]; current_page: number; last_page: number; total: number; from: number | null; to: number | null }; statistics: { total: number; active: number; inactive: number }; filters: Filters; errors?: Record<string, string> };
const base = '/planner/workers';
const empty = { first_name: '', middle_name: '', last_name: '', contact_number: '', position: '', company: '', mobile_number: '', emergency_first_name: '', emergency_middle_name: '', emergency_last_name: '', emergency_contact_number: '', emergency_relationship: '', photo: null as File | null };
const positions = ['Foreman','Leadman','Electrician','Installer','Technician','Helper','Driver','Safety Officer','Other'];
const fields = [['first_name','First Name',true],['middle_name','Middle Name',false],['last_name','Last Name',true],['contact_number','Contact Number',false]] as const;
export default function Workers() {
    const { workers, statistics, filters, positions: filterPositions, companies, errors = {} } = usePage<Props>().props;
    const [view, setView] = useState<'card'|'list'>('card');
    const [exportError, setExportError] = useState('');
    const [exporting, setExporting] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const [mode, setMode] = useState<'create'|'edit'|'view'|'deactivate'|'reactivate'|'id'|null>(null);
    const [selected, setSelected] = useState<Worker|null>(null);
    const [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const form = useForm(empty);
    function navigate(changes: Partial<Filters> & {page?: number} = {}) {
        router.get(base, {...filters, search, page: 1, ...changes}, {preserveState: true, preserveScroll: true, replace: true});
    }
    const [detailError, setDetailError] = useState('');
    const [loadingDetail, setLoadingDetail] = useState(false);
    async function open(next: NonNullable<typeof mode>, worker: Worker|null = null) {
        setDetailError(''); setExportError(''); setSelected(worker); setConfirmed(false); form.clearErrors();
        if (worker && (next === 'edit' || next === 'view')) {
            setLoadingDetail(true); setMode(next);
            try {
                const response = await fetch(`${base}/${worker.id}`, {headers: {Accept: 'application/json'}});
                if (!response.ok) throw new Error('Request failed');
                worker = (await response.json()).worker as Worker;
                setSelected(worker);
            } catch { setDetailError('Unable to load worker details. Close and retry.'); return; }
            finally { setLoadingDetail(false); }
        }
        form.setData(worker ? {first_name: worker.first_name, middle_name: worker.middle_name ?? '', last_name: worker.last_name, contact_number: worker.contact_number ?? '', position: worker.position, company: worker.company ?? '', mobile_number: worker.mobile_number ?? '', emergency_first_name: worker.emergency_first_name ?? '', emergency_middle_name: worker.emergency_middle_name ?? '', emergency_last_name: worker.emergency_last_name ?? '', emergency_contact_number: worker.emergency_contact_number ?? '', emergency_relationship: worker.emergency_relationship ?? '', photo: null} : {...empty});
        setMode(next);
    }
    function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const options = {preserveScroll: true, onSuccess: () => setMode(null)};
        if (mode === 'edit' && selected) {
            form.transform(data => ({...data, _method: 'PUT'}));
            form.post(`${base}/${selected.id}`, {...options, forceFormData: true});
        }
        else if (mode === 'create') {
            form.transform(data => data);
            form.post(base, {...options, forceFormData: true});
        }
    }
    function changeStatus() {
        if (!selected || busy || (mode !== 'deactivate' && mode !== 'reactivate') || (mode === 'deactivate' && !confirmed)) return;
        router.post(`${base}/${selected.id}/${mode}`, {confirmed}, {preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: () => setMode(null)});
    }
    async function exportId(worker: Worker, print: boolean) {
        const element = document.getElementById(`worker-id-${worker.id}`);
        if (!element || exporting || !worker.is_active || !worker.qr_token) return;
        const popup = print ? window.open('', '_blank', 'width=500,height=700') : null;
        if (print && !popup) { setExportError('Allow pop-ups to print the ID.'); return; }
        setExporting(true); setExportError('');
        try {
            const url = await toPng(element, { pixelRatio: 3, backgroundColor: '#ffffff' });
            if (popup) {
                popup.document.title = 'Worker ID';
                const image = popup.document.createElement('img');
                image.style.width = '54mm'; image.style.height = 'auto';
                image.onload = () => { popup.focus(); popup.print(); };
                popup.document.body.appendChild(image); image.src = url;
            } else {
                const link = document.createElement('a'); link.download = `${worker.worker_code}.png`; link.href = url; link.click();
            }
        } catch { popup?.close(); setExportError('Unable to export the ID. Please try again.'); }
        finally { setExporting(false); }
    }
    return <><Head title="Workers"/><main className="min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">Field Operations</p><h1 className="text-2xl font-semibold">Workers</h1><p className="text-sm text-muted-foreground">Manage field personnel and deployment assignments.</p></div><div className="flex gap-2"><Button variant="outline" onClick={() => router.reload()}><RefreshCw size={16}/> Refresh</Button><Button onClick={() => open('create')}><Plus size={16}/> Add Worker</Button></div></header>
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">{([['Total Workers',statistics.total],['Active Workers',statistics.active],['Inactive Workers',statistics.inactive]] as const).map(([label,value]) => <div key={label} className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{value.toLocaleString()}</p></div>)}</section>
        <section className="overflow-hidden rounded-lg border bg-card"><div className="flex items-center justify-between border-b px-4 py-3 font-semibold">Worker Directory<span className="text-xs font-normal text-muted-foreground">{workers.total} workers</span></div><form className="flex flex-wrap items-center gap-2 border-b p-4" onSubmit={e => {e.preventDefault(); navigate();}}><Input className="min-w-[180px] flex-1" aria-label="Search workers" placeholder="Search worker code, name or position..." value={search} onChange={e => setSearch(e.target.value)}/><Button type="submit" variant="outline"><Search size={16}/> Search</Button><select aria-label="Status" className="h-9 rounded-md border bg-background px-2 text-sm" value={filters.status} onChange={e => navigate({status:e.target.value})}><option value="all">All Statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select><select aria-label="Position filter" value={filters.position} onChange={e=>navigate({position:e.target.value})} className="h-9 rounded-md border bg-background px-2 text-sm"><option value="">All Positions</option>{filterPositions.map(p=><option key={p}>{p}</option>)}</select><select aria-label="Company filter" value={filters.company} onChange={e=>navigate({company:e.target.value})} className="h-9 rounded-md border bg-background px-2 text-sm"><option value="">All Companies</option>{companies.map(p=><option key={p}>{p}</option>)}</select><select aria-label="Rows per page" className="h-9 rounded-md border bg-background px-2 text-sm" value={filters.per_page} onChange={e => navigate({per_page:Number(e.target.value)})}>{[25,50,100].map(n => <option key={n} value={n}>{n} per page</option>)}</select><div className="ml-auto flex shrink-0 items-center gap-1">
            <Button type="button" size="sm" variant={view==='card'?'default':'outline'} aria-pressed={view==='card'} onClick={()=>setView('card')}><LayoutGrid size={16}/> Cards</Button>
            <Button type="button" size="sm" variant={view==='list'?'default':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16}/> List</Button>
        </div></form>
        {exportError && <p role="alert" className="p-3 text-sm text-red-600">{exportError}</p>}
        {view==='card' && workers.data.length>0 ? <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {workers.data.map(w=><div key={w.id} className="flex w-full min-w-0 flex-col overflow-hidden rounded-lg border bg-card transition-colors hover:border-muted-foreground/40">
                <div className="h-1 bg-[#c8102e]" />
                <div className="flex flex-1 flex-col items-center gap-1.5 p-3 text-center">
                    <div className="flex size-12 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground">
                        {w.photo_url ? <img src={w.photo_url} alt="Worker photo" className="size-full object-cover"/> : <span className="text-lg font-semibold">{w.first_name.charAt(0)}{w.last_name.charAt(0)}</span>}
                    </div>
                    <p className="break-words font-semibold">{w.full_name}</p>
                    <p className="text-xs text-muted-foreground">{w.position}{w.company ? ` · ${w.company}` : ''}</p>
                    <p className="break-all font-mono text-xs text-muted-foreground">{w.worker_code}</p>
                    <p className={`text-xs ${w.is_active?'text-emerald-600 dark:text-emerald-400':'text-muted-foreground'}`}>{w.is_active?'● Active':'Inactive'}</p>
                    <Button variant="outline" size="sm" className="mt-auto w-full" onClick={()=>open('id',w)}><ContactRound size={15}/> View ID</Button>
                </div>
                <div className="flex flex-wrap justify-center gap-1 border-t px-2 py-1">
                    <Button variant="ghost" size="icon" title="View" aria-label="View worker" onClick={()=>open('view',w)}><Eye size={16}/></Button>
                    <Button variant="ghost" size="icon" title="Edit" aria-label="Edit worker" onClick={()=>open('edit',w)}><Pencil size={16}/></Button>
                    <Button variant="ghost" size="icon" title={w.is_active?'Deactivate':'Reactivate'} aria-label={w.is_active?'Deactivate worker':'Reactivate worker'} onClick={()=>open(w.is_active?'deactivate':'reactivate',w)}>{w.is_active?<Ban size={16}/>:<RotateCcw size={16}/>}</Button>
                </div>
            </div>)}
        </div> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b bg-muted/50 text-muted-foreground"><tr>{['Worker Code','Full Name','Position','Contact No.','Status','Actions'].map(h => <th key={h} className="whitespace-nowrap px-4 py-3 text-xs font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{workers.data.map(w => <tr key={w.id} className="hover:bg-muted/30"><td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{w.worker_code}</td><td className="px-4 py-3 font-medium">{w.full_name}</td><td className="px-4 py-3">{w.position}</td><td className="px-4 py-3">{w.contact_number || '—'}</td><td className="px-4 py-3"><span className={w.is_active?'text-emerald-600 dark:text-emerald-400':'text-muted-foreground'}>{w.is_active?'Active':'Inactive'}</span></td><td className="px-4 py-3"><div className="flex gap-1"><Button variant="ghost" size="icon" title="View ID" aria-label="View ID" onClick={()=>open('id',w)}><ContactRound size={16}/></Button><Button variant="ghost" size="icon" title="View" aria-label="View worker" onClick={() => open('view',w)}><Eye size={16}/></Button><Button variant="ghost" size="icon" title="Edit" aria-label="Edit worker" onClick={() => open('edit',w)}><Pencil size={16}/></Button><Button variant="ghost" size="icon" title={w.is_active?'Deactivate':'Reactivate'} aria-label={w.is_active?'Deactivate worker':'Reactivate worker'} onClick={() => open(w.is_active?'deactivate':'reactivate',w)}>{w.is_active?<Ban size={16}/>:<RotateCcw size={16}/>}</Button></div></td></tr>)}{!workers.data.length && <tr><td colSpan={6} className="p-12 text-center"><Users className="mx-auto mb-3 text-muted-foreground"/><p className="font-medium">{statistics.total?'No matching workers':'No workers registered'}</p>{!statistics.total && <Button className="mt-3" onClick={() => open('create')}><Plus size={16}/> Add Worker</Button>}</td></tr>}</tbody></table></div> }

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-xs text-muted-foreground"><span>Showing {workers.from ?? 0}–{workers.to ?? 0} of {workers.total} workers</span><div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={workers.current_page<=1} onClick={() => navigate({page:workers.current_page-1})}>Previous</Button>Page {workers.current_page} of {workers.last_page}<Button size="sm" variant="outline" disabled={workers.current_page>=workers.last_page} onClick={() => navigate({page:workers.current_page+1})}>Next</Button></div></footer></section>
        {mode && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Worker management" className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-auto rounded-xl border bg-background p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{mode==='create'?'Register Worker':mode==='edit'?'Edit Worker':mode==='view'?'Worker Details':mode==='id'?'Worker Identification Card':mode==='deactivate'?'Deactivate Worker':'Reactivate Worker'}</h2><Button variant="ghost" size="icon" aria-label="Close" disabled={busy||form.processing||loadingDetail||exporting} onClick={() => setMode(null)}><X size={16}/></Button></div>
        {loadingDetail && <p>Loading worker details...</p>}{detailError && <p role="alert">{detailError}</p>}{!loadingDetail && !detailError && (mode==='create'||mode==='edit') && <form onSubmit={save} className="space-y-4"><p className="text-xs text-muted-foreground">Worker Code: {selected?.worker_code ?? 'Automatically generated'}</p><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label,required]) => <label key={key} className="space-y-1 text-sm"><span>{label}{required?' *':''}</span><Input required={required} maxLength={key==='contact_number'?30:100} value={form.data[key]} onChange={e => form.setData(key,e.target.value)}/>{form.errors[key] && <span className="text-xs text-red-600">{form.errors[key]}</span>}</label>)}</div><label className="block space-y-1 text-sm"><span>Position *</span><select required className="w-full rounded-md border bg-background p-2" value={positions.includes(form.data.position)?form.data.position:form.data.position?'Other':''} onChange={e=>form.setData('position',e.target.value)}><option value="">Select position</option>{positions.map(p=><option key={p}>{p}</option>)}</select>{(form.data.position==='Other'||(form.data.position&&!positions.includes(form.data.position)))&&<Input placeholder="Specify position" value={form.data.position==='Other'?'':form.data.position} onChange={e=>form.setData('position',e.target.value||'Other')}/>}</label><h3 className="border-t pt-3 font-semibold">Employment information</h3><div className="grid gap-3 sm:grid-cols-2">{([['company','Company',false],['mobile_number','Mobile No.',false]] as const).map(([key,label,required])=><label key={key} className="space-y-1 text-sm">{label}<Input required={required} value={form.data[key]} onChange={e=>form.setData(key,e.target.value)}/></label>)}</div><label className="block text-sm">ID Photo (optional)<Input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>form.setData('photo',e.target.files?.[0]??null)}/></label><h3 className="border-t pt-3 font-semibold">Emergency Contact</h3><div className="grid gap-3 sm:grid-cols-2">{([['emergency_first_name','First Name',true],['emergency_middle_name','Middle Name',false],['emergency_last_name','Last Name',true],['emergency_contact_number','Contact Number',false],['emergency_relationship','Relationship',false]] as const).map(([key,label,required])=><label key={key} className="space-y-1 text-sm">{label}{required?' *':''}<Input required={required} value={form.data[key]} onChange={e=>form.setData(key,e.target.value)}/></label>)}</div>{Object.entries(form.errors).map(([key,value])=><p key={key} className="text-xs text-red-600">{value}</p>)}<p className="text-xs text-muted-foreground">A unique QR identifier is generated at registration. Select View ID to print or download the ID.</p><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={form.processing} onClick={() => setMode(null)}>Cancel</Button><Button disabled={form.processing}>{form.processing?'Saving...':'Save Worker'}</Button></div></form>}
        {mode==='id' && selected && <div className="space-y-4">
            <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-lg border">
                <div id={`worker-id-${selected.id}`} style={{background:'#fff',color:'#111827',fontFamily:'Arial, sans-serif'}} className="flex min-h-[340px] flex-col text-center">
                    <div style={{background:'#c8102e',color:'#fff'}} className="px-2 py-4"><div className="text-2xl font-black italic">MOTOLITE</div><div className="text-[9px] tracking-wider">SOLAR EPC · FIELD OPERATIONS</div></div>
                    <div className="flex flex-1 flex-col items-center gap-2 px-3 py-4">
                        <div className="flex size-20 items-center justify-center rounded-lg" style={{background:'#f3f4f6',color:'#9ca3af'}}>{selected.photo_url ? <img src={selected.photo_url} alt="Worker photo" className="size-20 rounded-lg object-cover"/> : <UserRound size={48}/>}</div>
                        <div className="break-words text-base font-bold uppercase">{selected.full_name}</div>
                        <div className="text-sm font-semibold" style={{color:'#c8102e'}}>{selected.position}</div>
                        <div className="text-xs">{selected.company}</div><div className="break-all text-xs">{selected.worker_code}</div>
                        <div className="text-xs" style={{color:selected.is_active?'#047857':'#6b7280'}}>{selected.is_active?'Active':'Inactive'}</div>
                        <div className="mt-auto pt-2">{selected.is_active && selected.qr_token ? <QRCodeSVG value={selected.qr_token} size={100} marginSize={4} level="M"/> : <div className="text-xs">QR unavailable</div>}</div>
                        <div className="text-[9px] tracking-wide">SCAN FOR ATTENDANCE</div>
                    </div><div style={{background:'#c8102e',height:5}}/>
                </div>
            </div>
            {exportError && <p role="alert" className="text-sm text-red-600">{exportError}</p>}
            <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" disabled={exporting||!selected.is_active||!selected.qr_token} onClick={()=>void exportId(selected,true)}><Printer size={16}/> Print ID</Button>
                <Button disabled={exporting||!selected.is_active||!selected.qr_token} onClick={()=>void exportId(selected,false)}><Download size={16}/> Download PNG</Button>
            </div>
        </div>}
        {!loadingDetail && !detailError && mode==='view' && selected && <dl className="grid grid-cols-2 gap-3 text-sm">{[['Worker Code',selected.worker_code],['Full Name',selected.full_name],['Position',selected.position],['Company',selected.company||'—'],['Mobile No.',selected.mobile_number||'—'],['Emergency Contact',[selected.emergency_first_name,selected.emergency_middle_name,selected.emergency_last_name].filter(Boolean).join(' ')||'—'],['Emergency Number',selected.emergency_contact_number||'—'],['Relationship',selected.emergency_relationship||'—'],['Contact Number',selected.contact_number||'—'],['Status',selected.is_active?'Active':'Inactive'],['Deployments',String(selected.deployments_count)]].map(([label,value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl>}
        {(mode==='deactivate'||mode==='reactivate') && selected && <div className="space-y-4"><p className="text-sm">{mode==='deactivate'?'Deactivate':'Reactivate'} {selected.full_name} ({selected.worker_code})?</p>{mode==='deactivate' && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/> I understand this worker will no longer be eligible for new assignments. Existing history will be preserved.</label>}{Object.entries(errors).map(([k,v]) => <p key={k} className="text-xs text-red-600">{v}</p>)}<div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setMode(null)}>Cancel</Button><Button disabled={busy||(mode==='deactivate'&&!confirmed)} onClick={changeStatus}>{busy?'Processing...':'Confirm'}</Button></div></div>}
        </section></div>}
    </main></>;
}
