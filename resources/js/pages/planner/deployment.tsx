import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { CalendarDays, Truck, Users, Lock, Plus, Search, Eye, AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Team = { id: string; foreman: string; members: string[]; limit: number };
type Booking = { id: string; project: string; team: string; start: string; end: string; count: number; status: 'Draft' | 'Ready' | 'Deployed'; call: string; assembly: string };
const teams: Team[] = [
    { id: 'Team A', foreman: 'Mark Garcia', members: ['Juan Santos', 'Michael Reyes', 'John Paul Cruz', 'Christian Bautista', 'Rafael Dela Cruz', 'Kevin Aquino', 'Angelo Castillo', 'Joshua Mendoza'], limit: 8 },
    { id: 'Team B', foreman: 'Daniel Ramos', members: ['Gabriel Morales', 'James Torres', 'Adrian Rivera', 'Patrick Gonzales', 'Joseph Villanueva', 'Luis Flores'], limit: 6 },
    { id: 'Team C', foreman: 'Marco Reyes', members: ['Paolo Cruz', 'Eric Santos', 'Noel Ramos', 'Carlo Rivera', 'Ben Flores'], limit: 5 },
];
const projects = [
    { name: 'KFC – Marilao', ready: true }, { name: 'Robinsons – Malolos', ready: true },
    { name: 'Industrial Facility – Calamba', ready: true }, { name: 'Dela Cruz – Manila', ready: false },
    { name: 'Test – Sta. Maria', ready: false }, { name: 'SM – San Jose del Monte', ready: true }, { name: 'Puregold – Quezon City', ready: true },
];
const initial: Booking[] = [
    { id: 'DEP-001', project: projects[5].name, team: 'Team A', start: '2026-12-02', end: '2026-12-17', count: 8, status: 'Deployed', call: '07:00', assembly: 'Site entrance' },
    { id: 'DEP-002', project: projects[6].name, team: 'Team B', start: '2026-12-01', end: '2026-12-12', count: 6, status: 'Deployed', call: '07:00', assembly: 'Main gate' },
];
const day = (s: string, n = 1) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (s: string) => s ? new Date(`${s}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '—';
const overlap = (a: string, b: string, c: string, d: string) => a <= d && b >= c;
const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm text-foreground';
const panel = 'rounded-xl border bg-card text-card-foreground';
const badge = (s: string) => `inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${s === 'Available' || s === 'Ready' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : s === 'On Hold' || s === 'Booked' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-muted text-muted-foreground'}`;
export default function Deployment() {
    const [bookings, setBookings] = useState(initial);
    const [tab, setTab] = useState<'directory' | 'teams' | 'projects'>('directory');
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('All');
    const [start, setStart] = useState('2026-12-09');
    const [end, setEnd] = useState('2026-12-11');
    const [project, setProject] = useState('');
    const [teamId, setTeamId] = useState('Team C');
    const [count, setCount] = useState(5);
    const [call, setCall] = useState('07:00');
    const [assembly, setAssembly] = useState('');
    const [checks, setChecks] = useState([false, false, false]);
    const [modal, setModal] = useState(false);
    const [detail, setDetail] = useState<Booking | null>(null);
    const [message, setMessage] = useState('');
    const team = teams.find(t => t.id === teamId)!;
    const validDates = Boolean(start && end && start <= end);
    const conflicts = (id: string) => bookings.filter(b => b.team === id && b.status !== 'Draft' && overlap(start, end, b.start, b.end));
    function nextAvailable(id: string) {
        if (!validDates) return '';
        const duration = Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
        let candidate = start;
        const sorted = bookings.filter(b => b.team === id && b.status !== 'Draft').sort((a,b) => a.start.localeCompare(b.start));
        for (const b of sorted) if (overlap(candidate, day(candidate, duration), b.start, b.end)) candidate = day(b.end);
        return candidate;
    }
    const readyProjects = projects.filter(p => p.ready && !bookings.some(b => b.project === p.name && b.status !== 'Draft'));
    const eligible = readyProjects.some(p => p.name === project);
    const canSave = validDates && eligible && count >= 1 && count <= Math.min(team.limit, team.members.length) && Number.isInteger(count);
    const canConfirm = canSave && conflicts(teamId).length === 0 && Boolean(call && assembly.trim()) && checks.every(Boolean);
    function open(name = '') { setProject(name); setChecks([false,false,false]); setAssembly(''); setMessage(''); setModal(true); }
    function save(confirm: boolean) {
        if (!(confirm ? canConfirm : canSave)) return;
        setBookings(old => [...old, { id: `DEP-${String(old.length + 1).padStart(3,'0')}`, project, team: teamId, start, end, count, call, assembly, status: confirm ? 'Ready' : 'Draft' }]);
        setModal(false); setMessage(confirm ? 'Mock deployment confirmed. Team availability recalculated.' : 'Mock draft saved. Drafts do not reserve personnel.');
    }
    const filtered = bookings.filter(b => `${b.id} ${b.project} ${b.team}`.toLowerCase().includes(search.toLowerCase()) && (status === 'All' || b.status === status));
    return <><Head title="Deployment"/><main className="min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-[#C81020] dark:text-red-400">Field Operations</p><h1 className="text-2xl font-semibold">Deployment</h1><p className="text-sm text-muted-foreground">Schedule teams and prepare field mobilization.</p></div><Button onClick={() => open()}><Plus className="size-4"/> New Deployment</Button></header>
        <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">Frontend preview · Fictional teams and schedules. Changes stay in this page until refresh; no database records are modified.</div>
        {message && <p role="status" className="rounded-lg border p-3 text-sm">{message}</p>}
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[{label:'Ready Projects',value:readyProjects.length,Icon:CalendarDays},{label:'Active Deployments',value:bookings.filter(b=>b.status==='Deployed').length,Icon:Truck},{label:'Available Teams',value:validDates?teams.filter(t=>!conflicts(t.id).length).length:'—',Icon:Users},{label:'Blocked Projects',value:projects.filter(p=>!p.ready).length,Icon:Lock}].map(({label,value,Icon})=><div key={label} className={`${panel} p-4`}><div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{label}<Icon className="size-4"/></div><p className="mt-2 text-2xl font-semibold">{value}</p></div>)}</section>
        <section className={`${panel} flex flex-wrap items-end gap-3 p-4`}><div className="mr-auto"><h2 className="font-semibold">Availability window</h2><p className="text-xs text-muted-foreground">Check the entire proposed deployment period.</p></div><label className="text-xs">Start date<Input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label className="text-xs">End date<Input type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label>{!validDates&&<p className="w-full text-sm text-red-600">Select a valid date range.</p>}</section>
        <nav className="flex flex-wrap gap-2" aria-label="Deployment views">{([['directory','Deployments'],['teams','Team Availability'],['projects','Ready Projects']] as const).map(([key,label])=><Button key={key} variant={tab===key?'default':'outline'} onClick={()=>setTab(key)}>{label}</Button>)}</nav>
        {tab==='directory'&&<section className={`${panel} overflow-hidden`}><div className="flex flex-wrap items-center gap-2 border-b p-4"><h2 className="mr-auto font-semibold">Deployment Directory</h2><div className="flex items-center gap-2"><Search className="size-4 text-muted-foreground"/><Input placeholder="Search deployments" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="Status" className={`${selectClass} !w-auto`} value={status} onChange={e=>setStatus(e.target.value)}>{['All','Draft','Ready','Deployed'].map(s=><option key={s}>{s}</option>)}</select></div><div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{['Deployment','Project','Team','Schedule','Personnel','Status','Actions'].map(h=><th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{filtered.map(b=><tr key={b.id}><td className="p-3 font-mono text-xs">{b.id}</td><td className="p-3 font-medium">{b.project}</td><td className="p-3">{b.team}</td><td className="p-3">{fmt(b.start)} – {fmt(b.end)}</td><td className="p-3">{b.count}</td><td className="p-3"><span className={badge(b.status)}>{b.status}</span></td><td className="p-3"><Button variant="ghost" size="icon" aria-label="View deployment" onClick={()=>setDetail(b)}><Eye className="size-4"/></Button></td></tr>)}</tbody></table>{!filtered.length&&<p className="p-10 text-center text-muted-foreground">No matching deployments.</p>}</div></section>}
        {tab==='teams'&&<section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">{teams.map(t=>{const busy=validDates?conflicts(t.id):[];return <article key={t.id} className={`${panel} space-y-4 p-4`}><div className="flex justify-between gap-2"><div><h2 className="font-semibold">{t.id}</h2><p className="text-xs text-muted-foreground">Foreman: {t.foreman}</p></div><span className={badge(!validDates?'Select dates':busy.length?'Booked':'Available')}>{!validDates?'Select dates':busy.length?'Booked':'Available'}</span></div><div className="text-sm">Capacity: <b>{t.members.length} / {t.limit}</b></div><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-[#C81020]" style={{width:`${t.members.length/t.limit*100}%`}}/></div><div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Next available start for selected duration</p><p className="font-semibold">{fmt(nextAvailable(t.id))}</p>{busy.map(b=><p key={b.id} className="text-xs text-muted-foreground">{b.project} · until {fmt(b.end)}</p>)}</div><details className="text-sm"><summary className="cursor-pointer font-medium">Team members ({t.members.length})</summary><ul className="mt-2 space-y-1 text-muted-foreground">{t.members.map(n=><li key={n}>{n}</li>)}</ul></details></article>})}</section>}
        {tab==='projects'&&<section className={`${panel} divide-y`}><h2 className="p-4 font-semibold">Project readiness</h2>{projects.map(p=>{const booked=bookings.some(b=>b.project===p.name&&b.status!=='Draft');return <div key={p.name} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{p.name}</p><p className="text-xs text-muted-foreground">{!p.ready?'Awaiting material fulfillment':booked?'Deployment already scheduled':'Material requirements fulfilled (mock)'}</p></div><Button variant="outline" disabled={!p.ready||booked} onClick={()=>open(p.name)}>{!p.ready?'On Hold':booked?'Scheduled':'Prepare'}</Button></div>})}</section>}
        <footer className="flex gap-4 text-sm"><Link className="underline" href="/planner/projects">Projects</Link><Link className="underline" href="/planner/workers">Worker Directory</Link></footer>
        {modal&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="New deployment" className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto rounded-xl border bg-background p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">New Deployment</h2><Button variant="ghost" size="icon" aria-label="Close" onClick={()=>setModal(false)}><X className="size-4"/></Button></div><label className="block text-sm">Project<select className={selectClass} value={project} onChange={e=>setProject(e.target.value)}><option value="">Select ready project</option>{readyProjects.map(p=><option key={p.name}>{p.name}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Start date<Input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label className="text-sm">End date<Input type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label><label className="text-sm">Team<select className={selectClass} value={teamId} onChange={e=>{setTeamId(e.target.value);setCount(teams.find(t=>t.id===e.target.value)!.members.length)}}>{teams.map(t=><option key={t.id}>{t.id}</option>)}</select></label><label className="text-sm">Personnel count<Input type="number" min={1} max={team.limit} value={count} onChange={e=>setCount(Number(e.target.value))}/></label><label className="text-sm">Call time<Input type="time" value={call} onChange={e=>setCall(e.target.value)}/></label><label className="text-sm">Assembly point<Input value={assembly} onChange={e=>setAssembly(e.target.value)}/></label></div><p className="text-sm text-muted-foreground">Foreman: {team.foreman} · Maximum {team.limit} workers</p><p className="text-xs text-muted-foreground">Proposed personnel: {team.members.slice(0,Math.max(0,count)).join(', ')}</p>{validDates&&conflicts(teamId).length>0&&<div className="flex gap-2 rounded-lg border p-3 text-sm text-amber-700 dark:text-amber-300"><AlertTriangle className="size-4 shrink-0"/> Team booked. Next available start: {fmt(nextAvailable(teamId))}</div>}<div className="space-y-2 border-t pt-3">{['Tools and equipment prepared','Transportation arranged','Site access confirmed'].map((s,i)=><label key={s} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checks[i]} onChange={e=>setChecks(old=>old.map((v,j)=>j===i?e.target.checked:v))}/>{s}</label>)}</div><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={!canSave} onClick={()=>save(false)}>Save Draft</Button><Button disabled={!canConfirm} onClick={()=>save(true)}>Confirm Preparation</Button></div></section></div>}
        {detail&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Deployment details" className="w-full max-w-md space-y-3 rounded-xl border bg-background p-5"><div className="flex justify-between"><h2 className="font-semibold">{detail.id}</h2><Button variant="ghost" size="icon" aria-label="Close" onClick={()=>setDetail(null)}><X className="size-4"/></Button></div><p className="font-medium">{detail.project}</p><p>{detail.team} · {detail.count} personnel</p><p>{fmt(detail.start)} – {fmt(detail.end)}</p><p>Call time: {detail.call || '—'}</p><p>Assembly: {detail.assembly || '—'}</p><span className={badge(detail.status)}>{detail.status}</span></section></div>}
    </main></>;
}
