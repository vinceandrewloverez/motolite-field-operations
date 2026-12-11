import { Card } from '@/components/ui/card';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Plus, RefreshCw, Lock, Users, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Person = { id: number; name: string };
type Worker = { id: number; worker_code: string; full_name: string; position: string; is_active: boolean };
type Draft = { foreman_id: string; deployment_date: string; target_completion_date: string; call_time: string; assembly_point: string; tools_ready: boolean; transport_ready: boolean; site_access_confirmed: boolean; instructions: string; worker_ids: number[] };
type Deployment = Omit<Draft, 'foreman_id' | 'worker_ids'> & { id: number; deployment_code: string; status: string; foreman_id: number | null; foreman: Person | null; workers: Worker[] };
type Props = { project: { id: number; project_code: string; project_name: string; status: string; current_stage: string; hold_reason: string | null }; deployments: Deployment[]; foremen: Person[]; workers: Worker[]; permissions: { can_prepare: boolean }; errors?: Record<string,string> };
const blank: Draft = { foreman_id: '', deployment_date: '', target_completion_date: '', call_time: '', assembly_point: '', tools_ready: false, transport_ready: false, site_access_confirmed: false, instructions: '', worker_ids: [] };
const label = (s: string) => s.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
const control = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const requirements = [['tools_ready','Tools and equipment prepared'],['transport_ready','Transportation arranged'],['site_access_confirmed','Site access confirmed']] as const;
export default function DeploymentPreparation() {
 const { project, deployments, foremen, workers, permissions, errors = {} } = usePage<Props>().props;
 const base = `/planner/projects/${project.id}/deployments`;
 const [editing, setEditing] = useState<number | 'new' | null>(null);
 const [search, setSearch] = useState('');
 const [confirmId, setConfirmId] = useState<number | null>(null);
 const [ack, setAck] = useState(false);
 const [busy, setBusy] = useState(false);
 const form = useForm<Draft>({...blank});
 const canPrepare = permissions.can_prepare && project.status !== 'on_hold';
 const active = deployments.some(d => !['completed','cancelled'].includes(d.status));
 function open(d?: Deployment) {
  form.clearErrors(); setSearch('');
  form.setData(d ? { foreman_id: String(d.foreman_id ?? ''), deployment_date: d.deployment_date ?? '', target_completion_date: d.target_completion_date ?? '', call_time: (d.call_time ?? '').slice(0,5), assembly_point: d.assembly_point ?? '', tools_ready: d.tools_ready, transport_ready: d.transport_ready, site_access_confirmed: d.site_access_confirmed, instructions: d.instructions ?? '', worker_ids: d.workers.map(w=>w.id) } : {...blank, worker_ids: []});
  setEditing(d?.id ?? 'new');
 }
 function save(e: FormEvent) {
  e.preventDefault(); if (!canPrepare || form.processing || editing === null) return;
  const options = { preserveScroll: true, onSuccess: () => setEditing(null) };
  if (editing === 'new') form.post(base, options); else form.put(`${base}/${editing}`, options);
 }
 function confirm() {
  if (!canPrepare || !ack || busy || confirmId === null) return;
  router.post(`${base}/${confirmId}/confirm`, {confirmed:true}, {preserveScroll:true,onStart:()=>setBusy(true),onFinish:()=>setBusy(false),onSuccess:()=>{setConfirmId(null);setAck(false);}});
 }
 const selectedWorkers = workers.filter(w=>form.data.worker_ids.includes(w.id));
 return <PageContainer>
  <Head title="Deployment Preparation"/>
  <Button variant="ghost" asChild><Link href={`/planner/projects?project=${project.id}`}><ArrowLeft size={16}/> Back to Project</Link></Button>
  <PageHeader eyebrow="Field Operations" title="Deployment Preparation" description={`${project.project_code} · ${project.project_name}`} actions={<> <div className="flex gap-2"><Button variant="outline" onClick={()=>router.reload()} disabled={busy||form.processing}><RefreshCw size={16}/> Refresh</Button><Button disabled={!canPrepare||active||editing!==null} onClick={()=>open()}><Plus size={16}/> New Deployment</Button></div> </>} />
<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><StatCard title="Total Deployments" value={deployments.length} icon={ClipboardCheck} /><StatCard title="Drafts" value={deployments.filter(d=>d.status==='draft').length} icon={ClipboardCheck} /><StatCard title="Active Workers" value={workers.length} icon={Users} /></section>

  <Card className="block gap-0 shadow-none rounded-lg border bg-card p-4"><p className="text-sm font-medium">Project status: {label(project.status)}</p><p className="text-sm text-muted-foreground">Current stage: {label(project.current_stage)}</p>{!canPrepare && <div className="mt-3 flex gap-2 text-sm text-amber-700 dark:text-amber-400"><Lock size={17}/><span>{project.status==='on_hold' ? (project.hold_reason?.replace(/^\[WAREHOUSE_MATERIALS\]\s*/, '') || 'Project is on hold.') : 'Preparation is not available at the current lifecycle stage.'}</span></div>}</Card>
  {Object.entries(errors).map(([k,v])=><p role="alert" key={k} className="text-sm text-red-600 dark:text-red-400">{v}</p>)}
  {editing!==null && canPrepare && <form onSubmit={save} className="space-y-4 rounded-lg border bg-card p-5"><h2 className="font-semibold">{editing==='new'?'New Deployment':'Edit Draft'}</h2><div className="grid gap-3 md:grid-cols-2">
   <label className="space-y-1 text-sm">Deployment Date<Input type="date" value={form.data.deployment_date} onChange={e=>form.setData('deployment_date',e.target.value)}/></label>
   <label className="space-y-1 text-sm">Target Completion Date<Input type="date" min={form.data.deployment_date||undefined} value={form.data.target_completion_date} onChange={e=>form.setData('target_completion_date',e.target.value)}/></label>
   <label className="space-y-1 text-sm">Call Time<Input type="time" value={form.data.call_time} onChange={e=>form.setData('call_time',e.target.value)}/></label>
   <label className="space-y-1 text-sm">Assembly Point<Input maxLength={255} value={form.data.assembly_point} onChange={e=>form.setData('assembly_point',e.target.value)}/></label>
  </div><label className="block space-y-1 text-sm">Assigned Foreman<select className={control} value={form.data.foreman_id} onChange={e=>form.setData('foreman_id',e.target.value)}><option value="">Select Foreman</option>{foremen.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
  <div className="space-y-2"><div className="flex justify-between"><h3 className="flex items-center gap-2 text-sm font-medium"><Users size={16}/> Workers ({form.data.worker_ids.length})</h3><Link className="text-sm underline" href="/planner/workers">Manage Workers</Link></div><Input placeholder="Search workers" value={search} onChange={e=>setSearch(e.target.value)}/><div className="max-h-60 divide-y overflow-auto rounded-md border">{workers.filter(w=>`${w.worker_code} ${w.full_name} ${w.position}`.toLowerCase().includes(search.toLowerCase())).map(w=><label key={w.id} className="flex items-center gap-3 p-3 text-sm"><input type="checkbox" checked={form.data.worker_ids.includes(w.id)} onChange={e=>form.setData('worker_ids',e.target.checked?[...form.data.worker_ids,w.id]:form.data.worker_ids.filter(id=>id!==w.id))}/><span>{w.full_name} <span className="text-muted-foreground">· {w.position}</span></span></label>)}{workers.length===0&&<p className="p-3 text-sm text-muted-foreground">No active workers registered.</p>}</div><p className="text-xs text-muted-foreground">Selected: {selectedWorkers.map(w=>w.full_name).join(', ')||'None'}</p>{form.data.worker_ids.filter(id=>!workers.some(w=>w.id===id)).map(id=><Button key={id} type="button" variant="outline" onClick={()=>form.setData('worker_ids',form.data.worker_ids.filter(x=>x!==id))}>Remove inactive worker #{id}</Button>)}</div>
  <div className="space-y-2 border-t pt-4"><h3 className="text-sm font-semibold">Deployment Requirements</h3><p className="text-xs text-muted-foreground">Material readiness is controlled by the project lifecycle.</p>{requirements.map(([key,text])=><label key={key} className="flex gap-2 text-sm"><input type="checkbox" checked={form.data[key]} onChange={e=>form.setData(key,e.target.checked)}/>{text}</label>)}</div>
  <label className="block space-y-1 text-sm">Instructions<textarea className={control} rows={3} maxLength={5000} value={form.data.instructions} onChange={e=>form.setData('instructions',e.target.value)}/></label>{Object.entries(form.errors).map(([k,v])=><p key={k} className="text-xs text-red-600">{v}</p>)}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={form.processing} onClick={()=>setEditing(null)}>Cancel</Button><Button type="submit" loading={form.processing}>Save Draft</Button></div></form>}
  <Card className="block gap-0 shadow-none space-y-3 rounded-lg border bg-card p-4"><h2 className="font-semibold">Deployment Records</h2>{deployments.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">No deployments prepared yet.</p>}{deployments.map(d=><article key={d.id} className="space-y-3 rounded-md border p-4"><div className="flex justify-between"><strong>{d.deployment_code}</strong><span className="text-sm">{label(d.status)}</span></div><div className="grid gap-2 text-sm md:grid-cols-2"><p>Schedule: {d.deployment_date||'—'} to {d.target_completion_date||'—'}</p><p>Call time: {d.call_time||'—'}</p><p>Assembly: {d.assembly_point||'—'}</p><p>Foreman: {d.foreman?.name||'Unassigned'}</p><p>Workers: {d.workers.map(w=>w.full_name).join(', ')||'Unassigned'}</p></div><div className="text-xs text-muted-foreground">{requirements.map(([key,text])=>`${text}: ${d[key]?'Yes':'No'}`).join(' · ')}</div>{d.instructions&&<p className="whitespace-pre-wrap text-sm">{d.instructions}</p>}{canPrepare&&d.status==='draft'&&<div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={editing!==null||busy} onClick={()=>open(d)}>Edit Draft</Button><Button disabled={editing!==null||busy} onClick={()=>{setConfirmId(d.id);setAck(false);}}><ClipboardCheck size={16}/> Confirm Preparation</Button></div>}</article>)}</Card>
  {confirmId!==null&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="dialog" aria-modal="true" aria-label="Confirm deployment preparation" className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5"><h2 className="font-semibold">Confirm Deployment Preparation</h2><p className="text-sm text-muted-foreground">The server will validate schedule, personnel and requirements before advancing the project to Deployment.</p><label className="flex gap-2 text-sm"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> I confirm that the preparation details are correct.</label>{Object.entries(errors).map(([k,v])=><p key={k} className="text-xs text-red-600">{v}</p>)}<div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setConfirmId(null)}>Cancel</Button><Button loading={busy} disabled={!ack||busy||!canPrepare} onClick={confirm}>Confirm</Button></div></section></div>}
 </PageContainer>;
}
