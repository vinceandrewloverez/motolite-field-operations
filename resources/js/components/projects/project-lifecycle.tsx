import { useEffect, useId, useState } from 'react';
import { Check, Circle, CircleDot, AlertCircle, ChevronDown } from 'lucide-react';

const phases = [
    { label: 'Initiation', requirements: [{ value: 'registration', label: 'Project Registration', role: 'Project Planner' }] },
    { label: 'Planning', requirements: [
        { value: 'design_documentation', label: 'Design Documentation', role: 'Designer' },
        { value: 'material_requisition', label: 'Material Requisition', role: 'Planner / Warehouseman' },
    ] },
    { label: 'Deployment', requirements: [{ value: 'deployment', label: 'Deployment', role: 'Project Planner' }] },
    { label: 'Execution', requirements: [
        { value: 'toolbox_talk', label: 'Toolbox Talk', role: 'Planner / Foreman' },
        { value: 'service_report', label: 'Service Report', role: 'Foreman / Leadman' },
        { value: 'daily_operations', label: 'Daily Operations', role: 'Foreman / Leadman' },
    ] },
    { label: 'Turnover', requirements: [{ value: 'site_acceptance', label: 'Site Acceptance', role: 'Foreman / Leadman' }] },
    { label: 'Closure', requirements: [{ value: 'project_closeout', label: 'Project Close', role: 'Project Planner' }] },
];

type Compliance = { schedule_configured: boolean; due_briefings: number; submitted: number; overdue: number; due_today: number };
type Props = {
    currentStage: string;
    status: string;
    holdReason?: string | null;
    selectedStage?: string;
    completedStages?: string[];
    stageCompletion?: Partial<Record<string, boolean>>;
    stagePersonnel?: Partial<Record<string, string[]>>;
    toolboxCompliance?: Compliance | null;
    onStageSelect?: (stage: string) => void;
};
type Tone = 'Completed' | 'In Progress' | 'Pending' | 'Action Required' | 'Overdue';
const styles: Record<Tone, string> = {
    Completed: 'border-[#13803D] bg-[#13803D] text-white',
    'In Progress': 'border-[#11166B] bg-[#11166B] text-white',
    Pending: 'border-zinc-200 bg-zinc-50 text-zinc-500',
    'Action Required': 'border-amber-400 bg-amber-50 text-amber-700',
    Overdue: 'border-red-500 bg-red-50 text-[#CE1026]',
};
const normalize = (stage: string) => ({ deployment_preparation: 'deployment', attendance: 'toolbox_talk', completed: 'project_closeout' } as Record<string,string>)[stage] ?? stage;
const phaseIndex = (stage: string) => phases.findIndex(p => p.requirements.some(r => r.value === normalize(stage)));

export default function ProjectLifecycle({ currentStage, status, holdReason, selectedStage = currentStage, completedStages = [], stageCompletion = {}, stagePersonnel = {}, toolboxCompliance = null, onStageSelect }: Props) {
    const current = phaseIndex(currentStage);
    const selectedValue = normalize(selectedStage);
    const selected = phaseIndex(selectedStage);
    const [expanded, setExpanded] = useState<number | null>(selected >= 0 ? selected : current >= 0 ? current : null);
    const uid = useId();
    useEffect(() => { setExpanded(selected >= 0 ? selected : current >= 0 ? current : null); }, [selected, selectedStage, current, currentStage]);
    const done = (value: string) => {
        const verified = stageCompletion[value] ?? completedStages.includes(value);
        if (value === 'toolbox_talk' && toolboxCompliance && (!toolboxCompliance.schedule_configured || toolboxCompliance.overdue > 0 || toolboxCompliance.submitted < toolboxCompliance.due_briefings)) return false;
        return verified;
    };
    const closed = status === 'completed' && currentStage === 'completed';
    const phaseTone = (i: number): Tone => {
        const requirements = phases[i].requirements;
        if (i === 3 && toolboxCompliance && toolboxCompliance.overdue > 0) return 'Overdue';
        if (i === current && status === 'on_hold') return 'Action Required';
        if (i === 3 && toolboxCompliance && toolboxCompliance.due_today > 0) return 'Action Required';
        if (requirements.every(r => done(r.value)) && (i !== 5 || closed)) return 'Completed';
        if (i < current || (i === current && closed)) return 'Action Required';
        if (i === current || requirements.some(r => done(r.value))) return 'In Progress';
        return 'Pending';
    };
    const renderDetails = (i: number) => {
        const requirements = phases[i].requirements;
        const selectedRequirement = requirements.find(r => r.value === selectedValue) ?? requirements[0];
        const personnel = stagePersonnel[selectedRequirement.value] ?? (selectedRequirement.value === 'deployment' ? stagePersonnel.deployment_preparation : undefined) ?? [];
        return <div className="min-w-0 border-t pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{phases[i].label}</h3>
                <span className="text-xs text-muted-foreground">{requirements.filter(r => done(r.value)).length} of {requirements.length} verified</span>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Phase requirements">
                {requirements.map(r => {
                    const overdue = r.value === 'toolbox_talk' && (toolboxCompliance?.overdue ?? 0) > 0;
                    const Icon = overdue ? AlertCircle : done(r.value) ? Check : Circle;
                    return <button key={r.value} type="button" disabled={!onStageSelect} aria-pressed={selectedValue === r.value} onClick={() => onStageSelect?.(r.value)} className={`flex max-w-full min-w-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium ${selectedValue === r.value ? 'border-[#11166B] text-[#11166B] bg-indigo-50' : 'border-zinc-200 text-muted-foreground hover:bg-muted'}`}>
                        <Icon size={14} className={`shrink-0 ${overdue ? 'text-[#CE1026]' : done(r.value) ? 'text-green-700' : ''}`}/><span className="break-words">{r.label}</span>
                    </button>;
                })}
            </div>
            <p className="mt-3 break-words text-xs text-muted-foreground">Responsible: {selectedRequirement.role}{personnel.length ? ` · ${personnel.join(', ')}` : ''}</p>
            {i === 2 && <p className="mt-2 text-xs text-muted-foreground">Schedule, assigned personnel, transportation, tools and site access.</p>}
            {i === 3 && toolboxCompliance && <div className="mt-3 space-y-1 text-xs">
                {toolboxCompliance.schedule_configured ? <>
                    <p className="text-muted-foreground">Toolbox Talk: {toolboxCompliance.submitted} of {toolboxCompliance.due_briefings} due briefings submitted.</p>
                    {toolboxCompliance.overdue > 0 && <p className="font-medium text-[#CE1026]">{toolboxCompliance.overdue} overdue briefing(s)</p>}
                    {toolboxCompliance.due_today > 0 && <p className="text-amber-700">{toolboxCompliance.due_today} briefing(s) due today</p>}
                </> : <p className="text-amber-700">Working schedule not configured.</p>}
            </div>}
            {i === current && status === 'on_hold' && <p className="mt-2 break-words text-xs text-amber-700">{holdReason || 'Project on hold.'}</p>}
        </div>;
    };
    const phaseButton = (i: number, mobile: boolean) => {
        const tone = phaseTone(i);
        const Icon = tone === 'Completed' ? Check : tone === 'Action Required' || tone === 'Overdue' ? AlertCircle : tone === 'In Progress' ? CircleDot : Circle;
        return <button type="button" aria-expanded={expanded === i} aria-controls={`${uid}-${mobile ? 'mobile' : 'desktop'}-${i}`} onClick={() => { if (mobile && expanded === i) { setExpanded(null); return; } setExpanded(i); if (selected !== i) onStageSelect?.(phases[i].requirements[0].value); }} className={`flex min-w-0 gap-2 rounded-md p-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#11166B] ${mobile ? 'w-full items-center' : 'w-full flex-wrap items-center justify-center text-center rounded-full border'} ${expanded === i ? 'bg-zinc-100' : 'hover:bg-zinc-50'}`}>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${styles[tone]}`}><Icon size={16}/></span>
            <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold text-[#11166B]">{phases[i].label}</span><span className={`mt-1 block break-words text-[11px] ${tone === 'Overdue' ? 'text-[#CE1026]' : 'text-zinc-600'}`}>{tone}</span></span>
            {mobile && <ChevronDown size={16} className={`shrink-0 text-zinc-500 ${expanded === i ? 'rotate-180' : ''}`}/>}
        </button>;
    };
    return <section className="min-w-0 rounded-lg border border-zinc-200 bg-card p-3 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-[#11166B]">Project Lifecycle</h2><span className="text-xs text-zinc-500">Phase {current >= 0 ? current + 1 : '—'} of 6</span></div>
        <div className="hidden md:block">
            <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">{phases.map((p,i) => <div key={p.label} className="min-w-0">{phaseButton(i,false)}</div>)}</div>
            {phases.map((p,i) => <div key={p.label} id={`${uid}-desktop-${i}`} hidden={expanded !== i} className="mt-3">{expanded === i && renderDetails(i)}</div>)}
        </div>
        <div className="space-y-2 md:hidden">{phases.map((p,i) => <div key={p.label} className="min-w-0 rounded-md border border-zinc-200">{phaseButton(i,true)}<div id={`${uid}-mobile-${i}`} hidden={expanded !== i} className="p-2">{expanded === i && renderDetails(i)}</div></div>)}</div>
    </section>;
}
