import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Card } from '@/components/ui/card';
import { ClipboardList } from 'lucide-react';
import { Head, usePage } from '@inertiajs/react';
import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, CloudSun, CheckCircle2, Sun, Cloud, CloudDrizzle, CloudRain, CloudLightning, Wind } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Loader from '@/components/ui/loader';

const colors = { 'Sunny / Fair':'#F6C343', 'Cloudy / Dry':'#8D9BAA', 'Light Rain':'#8EC1E8', 'Heavy Rain':'#2F5E9E', Thunderstorm:'#4B2E83', Typhoon:'#1B1B2F' };
type Weather = keyof typeof colors;
const weatherIcons = { 'Sunny / Fair': Sun, 'Cloudy / Dry': Cloud, 'Light Rain': CloudDrizzle, 'Heavy Rain': CloudRain, Thunderstorm: CloudLightning, Typhoon: Wind };
function WeatherIcon({weather, size=18}:{weather:Weather;size?:number}) {
 const Icon=weatherIcons[weather];
 return <span className="inline-flex shrink-0 items-center justify-center rounded-md p-1" style={{backgroundColor:colors[weather]}}><Icon size={size} color={['Heavy Rain','Thunderstorm','Typhoon'].includes(weather)?'#fff':'#13263A'} aria-hidden="true"/></span>;
}
type Entry = { id:number; start:string; end:string; weather:Weather };
const conditions = Object.keys(colors) as Weather[];
const projects = [{id:'PRJ-2026-001',name:'KFC San Miguel Bulacan'},{id:'PRJ-2026-002',name:'KFC Gil Fernando'}];
const minutes = (t:string) => { const [h,m]=t.split(':').map(Number); return h*60+m; };
const readable = (t:string) => { if(t==='24:00')return '12:00 AM (next day)'; const [h,m]=t.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`; };
const duration = (n:number) => `${Math.floor(n/60)}h ${n%60}m`;
const dateKey = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function addDays(d:Date,n:number){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function monday(d:Date){return addDays(d,-(d.getDay()+6)%7);}
function point(r:number,a:number){return `${130+r*Math.sin(a)} ${130-r*Math.cos(a)}`;}
function sector(start:number,end:number,ring:number){
 const a=start/720*2*Math.PI,b=end/720*2*Math.PI,r=ring?100:56,q=ring?56:0;
 const large=b-a>Math.PI?1:0;
 return `M ${point(q,a)} L ${point(r,a)} A ${r} ${r} 0 ${large} 1 ${point(r,b)} L ${point(q,b)} ${q?`A ${q} ${q} 0 ${large} 0 ${point(q,a)}`:''} Z`;
}
function Wheel({entries,date}:{entries:Entry[];date:string}){
 return <svg viewBox="0 0 260 260" className="mx-auto w-full max-w-[220px]" role="img" aria-label={`Weather wheel for ${date}`}>
 <circle cx="130" cy="130" r="100" fill="#fff"/>
 {entries.flatMap(e=>[0,1].flatMap(ring=>{const s=Math.max(minutes(e.start),ring*720)-ring*720,t=Math.min(minutes(e.end),(ring+1)*720)-ring*720;if(t<=s)return [];const ranges=t-s===720?[[0,360],[360,720]]:[[s,t]];return ranges.map(([a,b],i)=><path key={`${e.id}-${ring}-${i}`} d={sector(a,b,ring)} fill={colors[e.weather]}><title>{e.start} - {e.end}: {e.weather}</title></path>);}))}
 {Array.from({length:12},(_,h)=><g key={h}><line x1="130" y1="130" x2={130+100*Math.sin(h*Math.PI/6)} y2={130-100*Math.cos(h*Math.PI/6)} stroke="#8794A0" strokeWidth=".8"/><text x={130+115*Math.sin(h*Math.PI/6)} y={130-115*Math.cos(h*Math.PI/6)} textAnchor="middle" dominantBaseline="central" fontSize="11" fill="currentColor">{h||12}</text></g>)}
 <circle cx="130" cy="130" r="56" fill="none" stroke="#8794A0"/><circle cx="130" cy="130" r="100" fill="none" stroke="#13263A" strokeWidth="2"/>
 </svg>;
}
type DayLog = { start:string; end:string; weather:Record<number,Weather>; notes:string };
const emptyDay = ():DayLog => ({start:'',end:'',weather:{},notes:''});
const time = (n:number) => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
function slotsFor(log:DayLog){
 const a=minutes(log.start), b=minutes(log.end);
 const slots:{start:number;end:number}[]=[];
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<300||b>1200||b<=a)return slots;
 for(let n=a;n<b;){const end=Math.min(b,(Math.floor(n/60)+1)*60);slots.push({start:n,end});n=end;}
 return slots;
}
function entriesFor(log:DayLog):Entry[]{
 const result:Entry[]=[];
 for(const slot of slotsFor(log))for(let n=slot.start;n<slot.end;n++){
  const weather=log.weather[n]; if(!weather)continue;
  const last=result[result.length-1];
  if(last?.weather===weather&&last.end===time(n))last.end=time(n+1);
  else result.push({id:n,start:time(n),end:time(n+1),weather});
 }
 return result;
}
export default function WeatherLogs(){
    const {url}=usePage();
    const initial=new URLSearchParams(url.split('?')[1]??'').get('project');
    const [project,setProject]=useState(projects.find(p=>p.id===initial)?.id??projects[0].id);
    const [open,setOpen]=useState(Boolean(projects.find(p=>p.id===initial)));
    const [day,setDay]=useState(dateKey(new Date()));
    const [week,setWeek]=useState(()=>monday(new Date()));
    const [drafts,setDrafts]=useState<Record<string,DayLog>>({});
    const [saved,setSaved]=useState<Record<string,DayLog>>({});
    const [saving,setSaving]=useState(false);
    const lock=useRef(false);
    const [notice,setNotice]=useState('');
    const [brush,setBrush]=useState<Weather>('Sunny / Fair');
    const [adjust,setAdjust]=useState<{start:number;end:number}|null>(null);
    const [from,setFrom]=useState('');
    const [until,setUntil]=useState('');
    const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
    useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
    const key=(d:string)=>`${project}|${d}`;
    const log=drafts[key(day)]??saved[key(day)]??emptyDay();
    const validHours = /^([01]\d|2[0-3]):[0-5]\d$/.test(log.start) && /^([01]\d|2[0-3]):[0-5]\d$/.test(log.end) && minutes(log.start)>=300 && minutes(log.end)<=1200 && minutes(log.end)>minutes(log.start);
    const [confirmed,setConfirmed]=useState<Record<string,string>>({});
    const signature=`${log.start}|${log.end}`;
    const ready=validHours && (confirmed[key(day)]===signature || (!drafts[key(day)] && Boolean(saved[key(day)])));
    const slots=ready?slotsFor(log):[];
    const entries=ready?entriesFor(log):[];
    const sum=(items:Entry[])=>items.reduce((n,e)=>n+minutes(e.end)-minutes(e.start),0);
    const expected=ready?minutes(log.end)-minutes(log.start):0;
    const filled=sum(entries);
    const complete=expected>0&&filled===expected;
    const days=Array.from({length:7},(_,i)=>addDays(week,i));
    const weekly=days.flatMap(d=>saved[key(dateKey(d))]?entriesFor(saved[key(dateKey(d))]):[]);
    const update=(patch:Partial<DayLog>)=>{setDrafts(old=>({...old,[key(day)]:{...log,...patch}}));setNotice('');};
    function selectDay(d:string){if(!d)return;setAdjust(null);setDay(d);setWeek(monday(new Date(`${d}T12:00:00`)));setNotice('');}
    function paint(a:number,b:number){
      if(!ready||saving||!Number.isInteger(a)||!Number.isInteger(b)||a<minutes(log.start)||b>minutes(log.end)||a>=b)return;
      const weather={...log.weather}; for(let n=a;n<b;n++)weather[n]=brush;
      update({weather});
    }
    function save(){if(!complete||lock.current)return;lock.current=true;setSaving(true);const k=key(day),snapshot={...log,weather:{...log.weather}};timer.current=setTimeout(()=>{setSaved(old=>({...old,[k]:snapshot}));setDrafts(old=>{const next={...old};delete next[k];return next;});setWeek(monday(new Date(`${day}T12:00:00`)));setNotice('Daily weather log saved.');setOpen(false);setSaving(false);lock.current=false;},500);}
    const selectClass='h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
    return <><Head title="Weather Logs"/><PageContainer>
      <PageHeader eyebrow="Field Operations" title="Weather Logs" description="Monitor daily weather reports across assigned projects." />
      {!open ? <>
        <Card className="flex flex-wrap items-end justify-between gap-3 rounded-lg border bg-card p-4 gap-0 shadow-none"><div><h2 className="text-sm font-semibold">Daily Weather Reports</h2><p className="mt-1 text-xs text-muted-foreground">Select a project to fill or review its report.</p></div><label className="text-xs font-medium">Report date<Input type="date" value={day} onChange={e=>selectDay(e.target.value)}/></label></Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[['Assigned projects',projects.length],['Reports completed',projects.filter(p=>saved[`${p.id}|${day}`]).length],['Not yet filled',projects.filter(p=>!saved[`${p.id}|${day}`]).length]].map(([label,n])=><StatCard key={label} title={String(label)} value={String(n)} icon={ClipboardList} description="Preview records" />)}</div>
        {notice&&<p role="status" className="text-sm text-green-700 dark:text-green-400">{notice}</p>}
        <Card className="rounded-lg border bg-card gap-0 py-0 shadow-none"><div className="border-b p-4 text-sm font-semibold">Assigned Projects</div><div className="divide-y">{projects.map(p=>{const k=`${p.id}|${day}`,done=Boolean(saved[k]);return <div key={p.id} className="flex flex-wrap items-center gap-3 p-4"><CloudSun size={22} className="text-muted-foreground"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{p.id}</p></div><span className={`rounded-md px-2 py-1 text-xs font-medium ${done?'bg-green-500/10 text-green-700 dark:text-green-400':'bg-amber-500/10 text-amber-700 dark:text-amber-400'}`}>{done?'Completed':drafts[k]?'Draft - not submitted':'Not yet filled'}</span><Button size="sm" variant={done?'outline':'default'} className={done?'':'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'} onClick={()=>{setProject(p.id);setNotice('');setOpen(true);}}>{done?'View Report':'Fill Report'}</Button></div>;})}</div></Card>
      </> : <>
      <div className="flex items-center justify-between"><Button variant="ghost" size="sm" disabled={saving} onClick={()=>{setAdjust(null);setOpen(false);}}><ArrowLeft size={16}/> Back to Reports</Button><span className="text-xs text-muted-foreground">{projects.find(p=>p.id===project)?.name}</span></div>
      <fieldset disabled={saving} className="min-w-0 space-y-4">
      <Card className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 gap-0 shadow-none">
        <label className="space-y-1 text-xs font-medium">Project site<select className={selectClass} value={project} onChange={e=>{setAdjust(null);setProject(e.target.value);setNotice('');}}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="space-y-1 text-xs font-medium">Date<Input type="date" value={day} onChange={e=>selectDay(e.target.value)}/></label>
        <label className="space-y-1 text-xs font-medium">What time did work start?<Input type="time" min="05:00" max="20:00" value={log.start} onChange={e=>{update({start:e.target.value,weather:{}});setAdjust(null);setConfirmed(old=>({...old,[key(day)]:""}));}}/></label>
        <label className="space-y-1 text-xs font-medium">What time did work finish?<Input type="time" min="05:00" max="20:00" value={log.end==='24:00'?'00:00':log.end} onChange={e=>{update({end:e.target.value,weather:{}});setAdjust(null);setConfirmed(old=>({...old,[key(day)]:""}));}}/></label>
      </Card>
      {!ready && <Card className="rounded-lg border bg-card p-4 space-y-3 gap-0 shadow-none"><h2 className="text-sm font-semibold">First, tell us when you worked</h2><p className="text-xs text-muted-foreground">Enter the actual start and end times between 5:00 AM and 8:00 PM. Only those hours will appear in the report.</p>{log.start && log.end && !validHours && <p role="alert" className="text-xs text-red-600">Choose an end time after the start time, within the 5 AM to 8 PM range.</p>}<Button type="button" disabled={!validHours} onClick={()=>{setConfirmed(old=>({...old,[key(day)]:signature}));}}>Continue</Button></Card>}
      {ready && <Card className="rounded-lg border bg-card gap-0 py-0 shadow-none">
        <div className="border-b p-4"><h2 className="text-sm font-semibold">Record the weather</h2><p className="mt-1 text-xs text-muted-foreground">Choose the weather, then tap the hours it applies to.</p></div>
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{conditions.map(c=><button key={c} type="button" aria-pressed={brush===c} onClick={()=>setBrush(c)} className={`flex items-center gap-2 rounded-md border p-2 text-left text-xs font-medium ${brush===c?'border-ring bg-muted ring-1 ring-ring':'hover:bg-muted'}`}><WeatherIcon weather={c}/>{c}</button>)}</div>
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm"><WeatherIcon weather={brush}/> {brush} selected</span><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>paint(minutes(log.start),minutes(log.end))}>Apply to whole day</Button><Button type="button" size="sm" variant="ghost" onClick={()=>update({weather:{}})}>Clear all</Button></div></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{slots.map(slot=>{
            const values=Array.from({length:slot.end-slot.start},(_,i)=>log.weather[slot.start+i]);
            const unique=[...new Set(values.filter(Boolean))]; const all=values.every(Boolean); const single=all&&unique.length===1?unique[0]:undefined;
            return <div key={slot.start} className="min-w-0 overflow-hidden rounded-lg border bg-card"><button type="button" aria-label={`${readable(time(slot.start))} to ${readable(time(slot.end))}: apply ${brush}`} onClick={()=>paint(slot.start,slot.end)} className="flex min-h-24 w-full flex-col items-center justify-center gap-1 p-2 hover:bg-muted/40" style={single?{backgroundColor:colors[single],color:['Heavy Rain','Thunderstorm','Typhoon'].includes(single)?'#fff':'#13263A'}:undefined}><span className="text-xs font-medium">{readable(time(slot.start))} - {readable(time(slot.end))}</span>{single?<WeatherIcon weather={single} size={22}/>:unique.length?<div className="flex gap-1">{unique.map(w=><WeatherIcon key={w} weather={w} size={14}/>)}</div>:<CloudSun size={22} className="text-muted-foreground"/>}<span className="text-xs">{single??(unique.length?(all?'Mixed weather':'Partly filled'):'Not filled')}</span></button><button type="button" className="w-full border-t px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted" onClick={()=>{setAdjust(slot);setFrom(time(slot.start));setUntil(time(slot.end));}}>Adjust minutes</button></div>;
          })}</div>
          {adjust&&<div className="space-y-3 rounded-lg border bg-muted/20 p-3"><h3 className="text-sm font-semibold">Weather changed within this hour?</h3><p className="text-xs text-muted-foreground">Choose the time range for {brush}.</p><div className="grid grid-cols-2 gap-2"><label className="text-xs">From<Input type="time" value={from} min={time(adjust.start)} max={time(adjust.end)} onChange={e=>setFrom(e.target.value)}/></label><label className="text-xs">Until<Input type="time" value={until} min={time(adjust.start)} max={time(adjust.end)} onChange={e=>setUntil(e.target.value)}/></label></div><div className="flex gap-2"><Button type="button" size="sm" disabled={!(minutes(from)>=adjust.start&&minutes(until)<=adjust.end&&minutes(until)>minutes(from))} onClick={()=>{paint(minutes(from),minutes(until));setAdjust(null);}}>Apply weather</Button><Button type="button" size="sm" variant="outline" onClick={()=>setAdjust(null)}>Cancel</Button></div></div>}
          <div className="space-y-2"><div className="relative h-5 overflow-hidden rounded-md border bg-muted">{entries.map(e=><span key={e.id} className="absolute inset-y-0" style={{left:`${(minutes(e.start)-minutes(log.start))/expected*100}%`,width:`${(minutes(e.end)-minutes(e.start))/expected*100}%`,background:colors[e.weather]}}/>)} </div><p role="status" className={`flex items-center gap-2 text-xs ${complete?'text-green-700 dark:text-green-400':'text-muted-foreground'}`}>{complete&&<CheckCircle2 size={15}/>} {complete?'All operating hours covered.':`${duration(filled)} of ${duration(expected)} filled. Fill every time block before saving.`}</p></div>
        </div>
        <div className="space-y-3 border-t p-4"><label className="block space-y-1 text-xs font-medium">Anything else to report? (Optional)<textarea className="min-h-16 w-full rounded-md border bg-background p-2 text-sm" value={log.notes} onChange={e=>update({notes:e.target.value})} placeholder="Optional site observations"/></label><div className="flex justify-end"><Button type="button" disabled={!complete||saving} aria-busy={saving} aria-label="Save Weather Report" className="min-w-44 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" onClick={save}>{saving?<Loader size="sm" className="text-primary-foreground"/>:'Save Weather Report'}</Button></div></div>
      </Card>}
      <Card className="rounded-lg border bg-card gap-0 py-0 shadow-none"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="flex items-center gap-2 text-sm font-semibold"><CloudSun size={17}/> Project Weather History</h2><p className="mt-1 text-xs text-muted-foreground">{duration(sum(weekly))} recorded this week</p></div><div className="flex items-center gap-2"><Button size="icon" variant="outline" aria-label="Previous week" onClick={()=>setWeek(w=>addDays(w,-7))}><ChevronLeft size={16}/></Button><span className="text-xs">{dateKey(days[0])} - {dateKey(days[6])}</span><Button size="icon" variant="outline" aria-label="Next week" onClick={()=>setWeek(w=>addDays(w,7))}><ChevronRight size={16}/></Button><Button size="sm" variant="ghost" onClick={()=>selectDay(dateKey(new Date()))}>This week</Button></div></div><div className="flex flex-wrap gap-3 border-b p-4 text-xs">{conditions.map(c=><span key={c} className="flex items-center gap-1"><WeatherIcon weather={c} size={14}/>{c}</span>)}<span>White = Unlogged | Inner: AM | Outer: PM</span></div><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{days.map(d=>{const k=dateKey(d),record=saved[key(k)],list=record?entriesFor(record):[];return <article key={k} className={`rounded-lg border p-3 ${day===k?'border-ring':''}`}><Wheel entries={list} date={k}/><h3 className="text-center text-sm font-semibold">{d.toLocaleDateString('en-PH',{weekday:'long'})}</h3><p className="text-center text-xs text-muted-foreground">{k}</p><div className="my-2 rounded-md bg-muted/40 p-2 text-xs">{list.length?conditions.filter(c=>list.some(e=>e.weather===c)).map(c=><div key={c} className="flex items-center gap-2 py-1"><WeatherIcon weather={c} size={14}/><span className="flex-1">{c}</span>{duration(sum(list.filter(e=>e.weather===c)))}</div>):'No weather logged'}</div>{record?.notes&&<p className="mb-2 break-words text-xs text-muted-foreground">{record.notes}</p>}<Button size="sm" variant="outline" className="w-full" onClick={()=>selectDay(k)}>Record / View</Button></article>;})}</div></Card>
      </fieldset></>}<p className="text-xs text-muted-foreground">Frontend preview. Records reset on refresh. Weather duration is not working time or downtime. Split overnight observations across dates.</p>
    </PageContainer></>;
}
