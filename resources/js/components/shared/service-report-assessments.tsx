import { useState } from 'react';
import { Check, Cloud, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

export const control = 'w-full min-w-0 rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-75 scheme-light dark:scheme-dark';
export const secondary = 'inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50';
export const primary = 'inline-flex items-center justify-center gap-2 rounded-md bg-[#11166B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#252a86] disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500';
export const panel = 'min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5';
export const capitalizeWords = (value: string) => value.replace(/(^|[\s\-/])([a-z])/g, (_match, separator: string, letter: string) => separator + letter.toUpperCase());
export const capitalizeSentences = (value: string) => value.replace(/(^|[.!?]\s+|\n+)([a-z])/g, (_match, separator: string, letter: string) => separator + letter.toUpperCase());

export type WeatherHour = { hour: number; condition: string | null; interrupted: boolean | null; remarks: string | null };
export type SiteCheck = { id: string; status: string | null; finding: string | null };
export type Reading = { id: string; before: string | number | null; after: string | number | null; interpretation: string | null };
export type Test = { id: string; result: string | null; observation: string | null };
export type ThermalComponent = { component: string; temperature: string | number | null; observation: string | null };
export type Thermal = { ambient_temperature: string | number | null; components: ThermalComponent[] };
export type Catalogs = { readings: Record<string, { label: string; unit: string; type: string }>; tests: Record<string, string>; site_checks: Record<string, string>; sign_off_roles: Record<string, string> };

export function Field({ label, children, required = false }: { label: string; children: ReactNode; required?: boolean }) {
    return <label className="block min-w-0"><span className="mb-1.5 block text-xs font-semibold text-foreground">{label}{required && <span className="ml-1 text-destructive">*</span>}</span>{children}</label>;
}

export function SectionTitle({ title, description }: { title: string; description?: string }) {
    return <div className="mb-4"><h2 className="text-base font-bold text-foreground">{title}</h2>{description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>}</div>;
}

const weatherOptions = [
    { number: 1, value: 'sunny', label: 'Sunny / Fair', color: '#f6c344', text: '#332300' },
    { number: 2, value: 'cloudy', label: 'Cloudy / Dry', color: '#a1a9b5', text: '#29313d' },
    { number: 3, value: 'light_rain', label: 'Light / Intermittent Rain', color: '#58a6da', text: '#0e2d4a' },
    { number: 4, value: 'heavy_rain', label: 'Heavy Rain', color: '#245899', text: '#ffffff' },
    { number: 5, value: 'thunderstorm', label: 'Thunderstorm / Lightning', color: '#6d4b9e', text: '#ffffff' },
    { number: 6, value: 'windy', label: 'Typhoon / Dangerous Winds', color: '#11166B', text: '#ffffff' },
];
const hours = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const emptyHour = (hour: number): WeatherHour => ({ hour, condition: null, interrupted: null, remarks: null });
const recorded = (row: WeatherHour) => Boolean(row.condition || row.interrupted !== null || row.remarks?.trim());

const dialPoint = (radius: number, angle: number) => {
    const radians = angle * Math.PI / 180;
    return [160 + radius * Math.cos(radians), 160 + radius * Math.sin(radians)];
};

const dialSector = (slot: number, innerRadius: number, outerRadius: number) => {
    const startAngle = slot * 30 - 105;
    const endAngle = slot * 30 - 75;
    const [outerStartX, outerStartY] = dialPoint(outerRadius, startAngle);
    const [outerEndX, outerEndY] = dialPoint(outerRadius, endAngle);
    const [innerStartX, innerStartY] = dialPoint(innerRadius, startAngle);
    const [innerEndX, innerEndY] = dialPoint(innerRadius, endAngle);

    return `M ${outerStartX} ${outerStartY} A ${outerRadius} ${outerRadius} 0 0 1 ${outerEndX} ${outerEndY} L ${innerEndX} ${innerEndY} A ${innerRadius} ${innerRadius} 0 0 0 ${innerStartX} ${innerStartY} Z`;
};

function RadialWeatherDial({
    rows,
    range,
    active,
    readOnly,
    onToggle,
}: {
    rows: WeatherHour[];
    range: number[];
    active: number[];
    readOnly: boolean;
    onToggle: (hour: number) => void;
}) {
    const rings = [
        { period: 'AM', hours: hours.slice(0, 12), innerRadius: 39, outerRadius: 77, labelRadius: 58 },
        { period: 'PM', hours: hours.slice(12, 24), innerRadius: 82, outerRadius: 120, labelRadius: 101 },
    ] as const;
    const recordedCount = rows.filter((row) => row.condition).length;

    return (
        <div className="min-w-0">
            <svg
                viewBox="0 0 320 320"
                className="mx-auto block aspect-square w-full max-w-[360px]"
                role="group"
                aria-label="24-hour weather wheel with AM on the inner ring and PM on the outer ring"
            >
                <circle cx="160" cy="160" r="121" fill="#ffffff" stroke="#11166B" strokeWidth="2" />
                {rings.flatMap((ring) => ring.hours.map((hour, slot) => {
                    const row = rows.find((item) => item.hour === hour);
                    const option = weatherOptions.find((item) => item.value === row?.condition);
                    const enabled = range.includes(hour);
                    const selected = active.includes(hour);
                    const state = option?.label ?? row?.condition ?? (enabled ? 'Not recorded' : 'Outside operating hours');
                    const fill = option?.color ?? (selected ? '#e5e7ff' : enabled ? '#ffffff' : '#f4f4f5');
                    return <path key={hour} d={dialSector(slot,ring.innerRadius,ring.outerRadius)} fill={fill} fillOpacity={enabled?1:0.58} stroke={selected?'#11166B':'#94a3b8'} strokeWidth={selected?3:1} role="button" tabIndex={readOnly||!enabled?-1:0} aria-label={`${hourLabel(hour)}: ${state}`} aria-pressed={selected} className={enabled&&!readOnly?'cursor-pointer outline-none hover:opacity-90 focus:stroke-[4]':'cursor-not-allowed'} onClick={()=>{if(!readOnly&&enabled)onToggle(hour);}} onKeyDown={(event)=>{if(!readOnly&&enabled&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onToggle(hour);}}}><title>{`${hourLabel(hour)} · ${state}`}</title></path>;
                }))}
                <circle cx="160" cy="160" r="36" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" pointerEvents="none" />
                {rings.flatMap((ring)=>ring.hours.map((hour,slot)=>{const angle=slot*30-90;const [x,y]=dialPoint(ring.labelRadius,angle);const enabled=range.includes(hour);const row=rows.find((item)=>item.hour===hour);return <g key={`label-${hour}`} pointerEvents="none"><text x={x} y={y+3} textAnchor="middle" fontSize="9" fontWeight="700" fill={enabled?'#11166B':'#a1a1aa'}>{String(hour).padStart(2,'0')}</text>{row?.interrupted&&<circle cx={x+7} cy={y-7} r="3.5" fill="#dc2626" stroke="#ffffff" strokeWidth="1"/>}</g>;}))}
                <circle cx="160" cy="160" r="3" fill="#11166B" pointerEvents="none" />
            </svg>
            <div className="-mt-2 flex items-center justify-center gap-4 text-xs text-muted-foreground"><span><strong className="text-foreground">AM</strong> inner</span><span><strong className="text-foreground">PM</strong> outer</span><span>{recordedCount}/{range.length} recorded</span></div>
        </div>
    );
}

export function WeatherWheel({ value, onChange, readOnly }: { value: WeatherHour[]; onChange: (rows: WeatherHour[]) => void; readOnly: boolean }) {
    const [selected, setSelected] = useState<number[]>([]);
    const [condition, setCondition] = useState('');
    const [interruption, setInterruption] = useState('');
    const [remarks, setRemarks] = useState('');
    const [scopeError, setScopeError] = useState('');
    const from = value.length ? Math.min(...value.map((row) => row.hour)) : 5;
    const to = value.length ? Math.max(...value.map((row) => row.hour)) : 20;
    const range = hours.filter((hour) => hour >= from && hour <= to);
    const rows = range.map((hour) => value.find((row) => row.hour === hour) ?? emptyHour(hour));
    const active = selected.filter((hour) => range.includes(hour));

    function changeScope(start: number, end: number) {
        if (readOnly) return;
        if (start > end) { setScopeError('End hour must not precede start hour.'); return; }
        if (rows.some((row) => (row.hour < start || row.hour > end) && recorded(row))) {
            setScopeError('Clear recorded hours before excluding them from the operating window.'); return;
        }
        setScopeError('');
        setSelected([]);
        onChange(hours.filter((hour) => hour >= start && hour <= end).map((hour) => rows.find((row) => row.hour === hour) ?? emptyHour(hour)));
    }
    function toggle(hour: number) {
        if (readOnly || !range.includes(hour)) return;
        if (condition === '__erase__') {
            onChange(rows.map((row) => row.hour === hour ? emptyHour(hour) : row));
            setSelected((old) => old.filter((item) => item !== hour));
            return;
        }
        if (condition) {
            onChange(rows.map((row) => row.hour === hour ? {...row,condition} : row));
            setSelected((old) => old.includes(hour) ? old : [...old,hour]);
            return;
        }
        setSelected((old) => old.includes(hour) ? old.filter((item) => item !== hour) : [...old,hour]);
    }
    function apply(clear = false) {
        if (readOnly || !active.length) return;
        const erase = clear || condition === '__erase__';
        onChange(rows.map((row) => !active.includes(row.hour) ? row : erase ? emptyHour(row.hour) : {
            ...row,
            condition: condition || row.condition,
            interrupted: interruption === '' ? row.interrupted : interruption === 'yes',
            remarks: remarks.trim() ? remarks.trim() : row.remarks,
        }));
        setScopeError('');
    }
    return <section className={panel}>
        <SectionTitle title="Hourly weather" description="Select one or more hours to record actual site conditions. Unrecorded hours are not assumed clear or productive." />
        <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Operating start"><select className={control} disabled={readOnly} value={from} onChange={(e) => changeScope(Number(e.target.value), to)}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></Field>
            <Field label="Operating end"><select className={control} disabled={readOnly} value={to} onChange={(e) => changeScope(from, Number(e.target.value))}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></Field>
        </div>
        {scopeError && <p className="mt-2 text-xs text-destructive" role="alert">{scopeError}</p>}
        {!readOnly&&<><div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Weather condition tool">
            {weatherOptions.map(option=><button key={option.value} type="button" aria-pressed={condition===option.value} onClick={()=>setCondition(option.value)} className={`inline-flex min-h-9 items-center gap-2 rounded border px-2.5 py-1.5 text-xs font-semibold transition-colors ${condition===option.value?'border-[#11166B] bg-indigo-50 text-[#11166B] ring-1 ring-[#11166B] dark:bg-indigo-950/50 dark:text-indigo-200':'border-border bg-background text-foreground hover:bg-muted'}`}><span className="flex size-4 shrink-0 items-center justify-center rounded-sm text-[10px] font-bold" style={{backgroundColor:option.color,color:option.text}}>{option.number}</span>{option.label}</button>)}
            <button type="button" aria-pressed={condition==='__erase__'} onClick={()=>setCondition('__erase__')} className={`inline-flex min-h-9 items-center rounded border px-4 py-1.5 text-xs font-semibold transition-colors ${condition==='__erase__'?'border-[#11166B] bg-indigo-50 text-[#11166B] ring-1 ring-[#11166B] dark:bg-indigo-950/50 dark:text-indigo-200':'border-border bg-background text-foreground hover:bg-muted'}`}>Eraser</button>
        </div><p className="mt-2 text-xs text-muted-foreground">Choose a weather button, then click an hour on the wheel. The sector is colored immediately.</p></>}
        <div className="mt-5 grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
            <div className="min-w-0">
                <RadialWeatherDial rows={rows} range={range} active={active} readOnly={readOnly} onToggle={toggle} />
            </div>
            <div className="min-w-0 space-y-3">
                {!readOnly && <><div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => setSelected(range)}>Select all hours</button><button type="button" className={secondary} onClick={() => setSelected([])}>Deselect</button></div><p className="text-xs font-medium text-foreground">{active.length ? active.sort((a,b) => a-b).map(hourLabel).join(', ') : 'Select hours on the wheel'}</p><Field label="Work interrupted"><select className={control} value={interruption} onChange={(e) => setInterruption(e.target.value)}><option value="">Keep existing assessment</option><option value="yes">Yes</option><option value="no">No</option></select></Field><Field label="Remarks"><input className={control} autoCapitalize="sentences" maxLength={1000} value={remarks} onChange={(e) => setRemarks(capitalizeSentences(e.target.value))} placeholder="Optional observation" /></Field><button type="button" className={primary} disabled={!active.length || (!condition && !interruption && !remarks.trim())} onClick={() => apply()}><Check size={15}/> Apply to selected</button></>}
                <div className="max-h-56 overflow-y-auto rounded-md border border-border"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-muted text-muted-foreground"><tr><th className="p-2">Hour</th><th className="p-2">Weather</th><th className="p-2">Interrupted</th></tr></thead><tbody className="divide-y divide-border">{rows.map((r) => <tr key={r.hour}><td className="p-2">{hourLabel(r.hour)}</td><td className="p-2">{weatherOptions.find((o) => o.value === r.condition)?.label ?? r.condition ?? '—'}{r.remarks && <span className="block break-words text-[10px] text-muted-foreground">{r.remarks}</span>}</td><td className="p-2">{r.interrupted === null ? '—' : r.interrupted ? 'Yes' : 'No'}</td></tr>)}</tbody></table></div>
            </div>
        </div>
    </section>;
}

export function SiteChecks({ catalog, value, onChange, readOnly }: { catalog: Catalogs['site_checks']; value: SiteCheck[]; onChange: (rows: SiteCheck[]) => void; readOnly: boolean }) {
    const rows = Object.entries(catalog).map(([id, label]) => ({ label, row: value.find((r) => r.id === id) ?? { id, status: null, finding: null } }));
    function update(id: string, change: Partial<SiteCheck>) { onChange(rows.map(({ row }) => row.id === id ? { ...row, ...change } : row)); }
    const passed = rows.filter(({ row }) => row.status === 'compliant').length;
    const failed = rows.filter(({ row }) => row.status === 'non_compliant').length;
    const unassessed = rows.filter(({row}) => !row.status || row.status === 'not_assessed').length;
    const statusOptions = [
        { value: 'compliant', label: 'Compliant', selected: 'border-green-600 bg-green-50 text-green-800 dark:bg-green-950/50 dark:text-green-300' },
        { value: 'non_compliant', label: 'Noncompliant', selected: 'border-red-600 bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300' },
        { value: 'not_applicable', label: 'Not applicable', selected: 'border-zinc-500 bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200' },
    ];
    function markAllCompliant() {
        if (!readOnly) onChange(rows.map(({row}) => ({...row,status:'compliant'})));
    }
    function clearAll() {
        if (!readOnly) onChange(rows.map(({row}) => ({...row,status:'not_assessed'})));
    }
    return <section className={panel}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <SectionTitle title="Site check" description="Assess every item. An unanswered check remains not assessed and is never treated as compliant."/>
            {!readOnly&&<div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={markAllCompliant}><Check size={15}/> Mark all compliant</button><button type="button" className={secondary} onClick={clearAll}>Clear assessments</button></div>}
        </div>
        <div className="mb-4 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-green-100 px-2.5 py-1 text-green-800 dark:bg-green-950 dark:text-green-300">{passed} compliant</span><span className="rounded-full bg-red-100 px-2.5 py-1 text-red-800 dark:bg-red-950 dark:text-red-300">{failed} noncompliant</span><span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{unassessed} not assessed</span></div>
        <div className="divide-y divide-border border-y border-border">
            {rows.map(({label,row}) => <div key={row.id} className="grid min-w-0 gap-3 py-3 lg:grid-cols-[minmax(180px,0.9fr)_minmax(220px,1.4fr)_auto] lg:items-center">
                <p className="break-words text-sm font-semibold text-foreground">{label}</p>
                <input className={control} autoCapitalize="sentences" disabled={readOnly} value={row.finding ?? ''} onChange={(e) => update(row.id,{finding:capitalizeSentences(e.target.value)})} maxLength={5000} placeholder="Condition or finding" aria-label={`${label} condition or finding`}/>
                <div className="grid grid-cols-3 overflow-hidden rounded-md border border-border" role="group" aria-label={`${label} assessment`}>
                    {statusOptions.map(option=><button key={option.value} type="button" disabled={readOnly} aria-pressed={row.status===option.value} onClick={()=>update(row.id,{status:option.value})} className={`min-h-10 border-r border-border px-2 py-2 text-xs font-medium last:border-r-0 disabled:opacity-70 ${row.status===option.value?option.selected:'bg-background text-muted-foreground hover:bg-muted'}`}>{option.label}</button>)}
                </div>
            </div>)}
        </div>
    </section>;
}

// inputMode only changes the keyboard; it does not validate the input.
// Keep the raw decimal string while editing, and never coerce a blank to zero.
const decimalEdit = /^-?\d*(?:\.\d*)?$/;
const completeDecimal = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

function DecimalInput({ value, onChange, readOnly }: {
    value: string | number | null;
    onChange: (value: string) => void;
    readOnly: boolean;
}) {
    const [rejected, setRejected] = useState(false);
    const [touched, setTouched] = useState(false);
    const raw = String(value ?? '');
    const invalid = raw !== '' && (!completeDecimal.test(raw) || !Number.isFinite(Number(raw)));
    const showError = !readOnly && (rejected || (invalid && (touched || !decimalEdit.test(raw))));
    return <>
        <input
            className={control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            disabled={readOnly}
            value={raw}
            aria-invalid={showError || undefined}
            onChange={event => {
                const next = event.target.value;
                if (!decimalEdit.test(next)) {
                    setRejected(true);
                    return;
                }
                setRejected(false);
                setTouched(false);
                onChange(next);
            }}
            onBlur={() => { setTouched(true); setRejected(false); }}
        />
        {showError && <span role="alert" className="mt-1 block text-xs text-destructive">Enter a valid number, e.g. 32.5 or -5.2.</span>}
    </>;
}

export function ReadingsAssessment({ catalog, value, onChange, readOnly, required }: { catalog: Catalogs['readings']; value: Reading[]; onChange: (rows: Reading[]) => void; readOnly: boolean; required: boolean }) {
    const rows = Object.entries(catalog).map(([id, definition]) => ({ definition, row: value.find((r) => r.id === id) ?? { id, before: null, after: null, interpretation: null } }));
    function update(id: string, change: Partial<Reading>) { onChange(rows.map(({row}) => row.id === id ? { ...row,...change } : row)); }
    return <section className={panel}><SectionTitle title="Technical readings" description={required ? 'Every after-service value must be recorded before submission. Before-service values are optional.' : 'Record only readings that were taken; blank values remain unrecorded.'}/><div className="grid gap-3 lg:grid-cols-2">{rows.map(({definition,row}) => <div key={row.id} className="rounded-lg border border-border p-3"><p className="mb-3 text-sm font-semibold text-foreground">{definition.label} <span className="text-xs font-normal text-muted-foreground">({definition.unit})</span></p><div className="grid grid-cols-2 gap-2"><Field label="Before">{definition.type === 'number' ? <DecimalInput value={row.before} readOnly={readOnly} onChange={v => update(row.id, {before:v})}/> : <input className={control} disabled={readOnly} value={row.before ?? ''} onChange={e => update(row.id, {before:e.target.value})}/>}</Field><Field label="After" required={required}>{definition.type === 'number' ? <DecimalInput value={row.after} readOnly={readOnly} onChange={v => update(row.id, {after:v})}/> : <input className={control} disabled={readOnly} value={row.after ?? ''} onChange={e => update(row.id, {after:e.target.value})}/>}</Field></div><div className="mt-3"><Field label="Interpretation"><textarea className={control} autoCapitalize="sentences" rows={2} disabled={readOnly} value={row.interpretation ?? ''} onChange={(e) => update(row.id,{interpretation:capitalizeSentences(e.target.value)})} maxLength={5000}/></Field></div></div>)}</div></section>;
}

export function TestsAssessment({ catalog, value, onChange, readOnly, required }: { catalog: Catalogs['tests']; value: Test[]; onChange: (rows: Test[]) => void; readOnly: boolean; required: boolean }) {
    const rows = Object.entries(catalog).map(([id, label]) => ({ label, row: value.find((r) => r.id === id) ?? { id, result: null, observation: null } }));
    const resultOptions = [
        { value: 'pass', label: 'Pass', selected: 'border-green-600 bg-green-50 text-green-800 dark:bg-green-950/50 dark:text-green-300' },
        { value: 'fail', label: 'Fail', selected: 'border-red-600 bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300' },
        { value: 'not_applicable', label: 'Not applicable', selected: 'border-zinc-500 bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200' },
    ];

    function update(id: string, change: Partial<Test>) {
        if (readOnly) return;
        onChange(rows.map(({ row }) => row.id === id ? { ...row, ...change } : row));
    }

    function markAllPass() {
        if (readOnly || !rows.length || rows.every(({ row }) => row.result === 'pass')) return;
        const hasExceptions = rows.some(({ row }) => row.result === 'fail' || row.result === 'not_applicable');
        const message = hasExceptions
            ? 'This will replace existing Fail and Not applicable results with Pass. Confirm only if every listed test has actually been performed and passed. Continue?'
            : 'Confirm that every listed test has actually been performed and passed before marking all as Pass. Continue?';
        if (!window.confirm(message)) return;
        onChange(rows.map(({ row }) => ({ ...row, result: 'pass' })));
    }

    return <section className={panel}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <SectionTitle title="Functional and safety tests" description={required ? 'Record a result for every listed test. Explain why a test is not applicable.' : 'Optional tests may remain unrecorded.'}/>
            {!readOnly && <button type="button" className={secondary} disabled={!rows.length || rows.every(({ row }) => row.result === 'pass')} onClick={markAllPass}><Check size={15}/> Mark all as Pass</button>}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
            {rows.map(({ label, row }) => {
                const answered = resultOptions.some(option => option.value === row.result);
                return <div key={row.id} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                    <div>
                        <p className="mb-1.5 text-xs font-semibold text-foreground">{label}{required && <span className="ml-1 text-destructive">*</span>}</p>
                        <div className="grid grid-cols-3 overflow-hidden rounded-md border border-border" role="group" aria-label={`${label} result`}>
                            {resultOptions.map(option => <button key={option.value} type="button" disabled={readOnly} aria-pressed={row.result === option.value} onClick={() => update(row.id, { result: option.value })} className={`min-h-10 min-w-0 border-r border-border px-2 py-2 text-xs font-medium last:border-r-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default disabled:opacity-70 ${row.result === option.value ? option.selected : 'bg-background text-muted-foreground hover:bg-muted'}`}>{option.label}</button>)}
                        </div>
                        <div className="mt-1 flex min-h-6 items-center justify-between gap-2">
                            <span className="text-xs text-muted-foreground">{answered ? 'Result recorded' : 'Not recorded'}</span>
                            {!readOnly && answered && <button type="button" className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Clear ${label} result`} onClick={() => update(row.id, { result: 'not_recorded' })}>Clear</button>}
                        </div>
                    </div>
                    <Field label="Observation" required={required && row.result === 'not_applicable'}>
                        <textarea className={control} autoCapitalize="sentences" disabled={readOnly} rows={2} maxLength={5000} value={row.observation ?? ''} placeholder={row.result === 'not_applicable' ? 'Explain why this test is not applicable.' : 'Enter observation'} onChange={e => update(row.id, { observation: capitalizeSentences(e.target.value) })}/>
                    </Field>
                </div>;
            })}
        </div>
    </section>;
}

export function ThermalAssessment({ value, onChange, readOnly, required }: { value: Thermal; onChange: (data: Thermal) => void; readOnly: boolean; required: boolean }) {
    function update(index: number, change: Partial<ThermalComponent>) { onChange({...value,components:value.components.map((row,i)=>i===index?{...row,...change}:row)}); }
    return <section className={panel}><SectionTitle title="Thermal scan" description={required?'Ambient temperature and at least one measured component are required.':'Optional; record actual scan measurements only.'}/><div className="mb-4 max-w-sm"><Field label="Ambient temperature (°C)" required={required}><DecimalInput value={value.ambient_temperature} readOnly={readOnly} onChange={v=>onChange({...value,ambient_temperature:v})}/></Field></div><div className="space-y-3">{value.components.map((row,i)=><div key={i} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"><Field label="Component / identification" required={required}><input className={control} autoCapitalize="words" disabled={readOnly} value={row.component} maxLength={255} onChange={(e)=>update(i,{component:capitalizeWords(e.target.value)})}/></Field><Field label="Measured temperature (°C)" required={required}><DecimalInput value={row.temperature} readOnly={readOnly} onChange={v=>update(i,{temperature:v})}/></Field><div className="sm:col-span-2"><Field label="Scan observation"><textarea className={control} autoCapitalize="sentences" rows={2} disabled={readOnly} value={row.observation??''} maxLength={5000} onChange={(e)=>update(i,{observation:capitalizeSentences(e.target.value)})}/></Field></div>{!readOnly&&<button type="button" className={secondary+' w-fit text-destructive'} onClick={()=>onChange({...value,components:value.components.filter((_,index)=>index!==i)})}><Trash2 size={15}/> Remove component</button>}</div>)}</div>{!value.components.length&&<p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No components recorded.</p>}{!readOnly&&<button type="button" className={secondary+' mt-3'} disabled={value.components.length>=100} onClick={()=>onChange({...value,components:[...value.components,{component:'',temperature:null,observation:null}]})}><Plus size={15}/> Add scanned component</button>}</section>;
}
