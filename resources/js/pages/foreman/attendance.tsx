import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { QrCode, Users, Clock, CheckCircle2, Search, LogIn, LogOut, X, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Worker = { id: string; name: string; position: string; project: string };
type Entry = { worker: string; project: string; date: string; timeIn: string; timeOut?: string };
const projects = [{ id: 'PRJ-2026-001', name: 'KFC San Miguel Bulacan' }, { id: 'PRJ-2026-002', name: 'KFC Gil Fernando' }];
const workers: Worker[] = [
    { id: 'WRK-001', name: 'Juan Dela Cruz', position: 'Electrician', project: projects[0].id },
    { id: 'WRK-002', name: 'Mark Santos', position: 'Installer', project: projects[0].id },
    { id: 'WRK-003', name: 'Jose Reyes', position: 'Installer', project: projects[0].id },
    { id: 'WRK-004', name: 'Paolo Garcia', position: 'Electrician', project: projects[1].id },
    { id: 'WRK-005', name: 'Miguel Ramos', position: 'Installer', project: projects[1].id },
];
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const now = () => new Date().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export default function Attendance() {
    const { url } = usePage();
    const requested = new URLSearchParams(url.split('?')[1] ?? '').get('project');
    const [project, setProject] = useState(projects.some(p => p.id === requested) ? requested! : projects[0].id);
    const [date, setDate] = useState(today);
    const [entries, setEntries] = useState<Entry[]>([]);
    const [mode, setMode] = useState<'in' | 'out'>('in');
    const [code, setCode] = useState('');
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
    const assigned = workers.filter(w => w.project === project);
    const records = entries.filter(e => e.project === project && e.date === date);
    const getEntry = (id: string) => records.find(e => e.worker === id);
    const visible = assigned.filter(w => `${w.name} ${w.id} ${w.position}`.toLowerCase().includes(search.toLowerCase()) && (filter === 'all' || (filter === 'pending' ? !getEntry(w.id) : filter === 'out' ? !!getEntry(w.id)?.timeOut : !!getEntry(w.id) && !getEntry(w.id)?.timeOut)));
    function record(id: string) {
        const worker = assigned.find(w => w.id === id.trim().toUpperCase());
        const fail = (text: string) => setNotice({ text, error: true });
        if (date !== today()) return fail('Attendance can only be recorded for today.');
        if (!worker) return fail('Worker not found in the selected project.');
        const existing = getEntry(worker.id);
        if (mode === 'in' && existing) return fail('Worker already timed in today.');
        if (mode === 'out' && (!existing || existing.timeOut)) return fail('No active time-in record for this worker.');
        const time = now();
        setEntries(prev => mode === 'in' ? [...prev, { worker: worker.id, project, date, timeIn: time }] : prev.map(e => e.worker === worker.id && e.project === project && e.date === date ? { ...e, timeOut: time } : e));
        setNotice({ text: `${worker.name} successfully timed ${mode} at ${time}.`, error: false });
        setCode('');
    }
    const stats = [{ label: 'Assigned Workers', value: assigned.length, icon: Users }, { label: 'Recorded Today / Selected Date', value: records.length, icon: CheckCircle2 }, { label: 'Not Yet Recorded', value: assigned.length - records.length, icon: Clock }, { label: 'Timed Out', value: records.filter(e => e.timeOut).length, icon: LogOut }];
    return <>
        <Head title="QR Attendance" />
        <div className="flex min-h-full min-w-0 flex-col gap-5 bg-background p-4 text-foreground md:p-6">
            <div><p className="text-[11px] font-semibold uppercase tracking-wider text-[#ce1026] dark:text-red-400">Field Operations</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">QR Attendance</h1><p className="mt-1 text-sm text-muted-foreground">Record and monitor worker attendance at assigned sites.</p></div>
            <section className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
                <label className="min-w-[200px] flex-1 text-xs font-medium">Assigned Project<select value={project} onChange={e => { setProject(e.target.value); setNotice(null); setCode(''); }} className="mt-1 block h-9 w-full rounded-md border border-input bg-background px-3 text-sm">{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <label className="text-xs font-medium">Attendance Date<Input type="date" value={date} max={today()} onChange={e => { setDate(e.target.value); setNotice(null); }} className="mt-1" /></label>
            </section>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map(s => <div key={s.label} className="rounded-lg border bg-card p-4"><div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{s.label}<s.icon size={16}/></div><p className="mt-2 text-2xl font-semibold tabular-nums">{s.value}</p></div>)}</div>
            <section className="rounded-lg border bg-card"><div className="border-b p-4"><h2 className="flex items-center gap-2 text-sm font-semibold"><QrCode size={17}/> Attendance Scanner</h2><p className="mt-1 text-xs text-muted-foreground">Frontend preview: enter a worker code or use a keyboard-emulating QR scanner. Camera scanning is not connected.</p></div>
                <div className="space-y-4 p-4"><div className="flex flex-wrap gap-2">{(['in','out'] as const).map(m => <Button key={m} type="button" size="sm" variant={mode === m ? 'default' : 'outline'} className={mode === m ? 'bg-[#ce1026] text-white hover:bg-[#b20e21]' : ''} onClick={() => { setMode(m); setNotice(null); }}>{m === 'in' ? <LogIn size={15}/> : <LogOut size={15}/>} Time {m === 'in' ? 'In' : 'Out'}</Button>)}</div>
                <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); record(code); }}><Input aria-label="Worker QR code" placeholder="Enter or scan worker code (e.g. WRK-001)" value={code} onChange={e => setCode(e.target.value)} className="min-w-[200px] flex-1"/><Button disabled={!code.trim() || date !== today()} className="bg-[#ce1026] text-white hover:bg-[#b20e21]">Record Attendance</Button></form>
                {notice && <div role="status" className={`flex items-center justify-between gap-2 rounded-md border p-3 text-sm ${notice.error ? 'border-red-500/30 text-red-600 dark:text-red-400' : 'border-green-500/30 text-green-700 dark:text-green-400'}`}>{notice.text}<Button size="icon" variant="ghost" aria-label="Dismiss" onClick={() => setNotice(null)}><X size={15}/></Button></div>}
                </div></section>
            <section className="min-w-0 overflow-hidden rounded-lg border bg-card"><div className="border-b p-4"><h2 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={17}/> Worker Attendance</h2><p className="mt-1 text-xs text-muted-foreground">Review records or manually record attendance for assigned workers.</p></div>
                <div className="flex flex-wrap gap-3 border-b p-4"><div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><Input aria-label="Search workers" className="pl-9" placeholder="Search worker or ID..." value={search} onChange={e => setSearch(e.target.value)}/></div><select aria-label="Attendance status" value={filter} onChange={e => setFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All Statuses</option><option value="pending">Not Recorded</option><option value="in">Timed In</option><option value="out">Timed Out</option></select></div>
                <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b bg-muted/50 text-muted-foreground"><tr>{['Worker','Position','Time In','Time Out','Status','Action'].map(h => <th key={h} className="whitespace-nowrap px-4 py-3 text-xs font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{visible.length === 0 ? <tr><td colSpan={6} className="p-10 text-center text-sm text-muted-foreground">No matching workers.</td></tr> : visible.map(w => { const e = getEntry(w.id); return <tr key={w.id}><td className="min-w-[160px] px-4 py-3"><p className="font-medium">{w.name}</p><p className="text-xs text-muted-foreground">{w.id}</p></td><td className="px-4 py-3 text-xs">{w.position}</td><td className="whitespace-nowrap px-4 py-3 text-xs">{e?.timeIn ?? '—'}</td><td className="whitespace-nowrap px-4 py-3 text-xs">{e?.timeOut ?? '—'}</td><td className="whitespace-nowrap px-4 py-3"><span className={`rounded-md px-2 py-1 text-xs font-medium ${e?.timeOut ? 'bg-muted text-muted-foreground' : e ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>{e?.timeOut ? 'Timed Out' : e ? 'Timed In' : 'Not Recorded'}</span></td><td className="px-4 py-3"><Button variant="outline" size="sm" disabled={date !== today() || (mode === 'in' ? !!e : !e || !!e.timeOut)} onClick={() => record(w.id)}>Time {mode === 'in' ? 'In' : 'Out'}</Button></td></tr>; })}</tbody></table></div><div className="border-t px-4 py-3 text-xs text-muted-foreground">Showing {visible.length} of {assigned.length} workers · Demo records reset on refresh.</div></section>
        </div>
    </>;
}
