import { router } from '@inertiajs/react';
import {
    AlertCircle, CalendarDays, ChevronDown, ChevronUp, Loader2,
    Plus, RefreshCw, Save, Trash2, X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

type Activity = {
    id: number;
    activity_name: string;
    planned_start_date: string;
    planned_end_date: string;
    weight: number;
    planned_progress: number | null;
    actual_progress: number | null;
    daily_records: {
        report_date: string;
        planned_percent: number;
        actual_percent: number;
    }[];
};

type Chart = {
    project_id: number;
    has_plan: boolean;
    approved_progress: number | null;
    activities: Activity[];
};

type PlanRow = {
    key: string;
    id?: number;
    activity_name: string;
    planned_start_date: string;
    planned_end_date: string;
    weight: string;
};

type Props = {
    projectId: number;
    canManage?: boolean;
    defaultExpanded?: boolean;
};

const day = 86_400_000;
const stamp = (value: string) => Date.parse(value + 'T00:00:00Z');
const shortDate = (value: string) =>
    new Date(stamp(value)).toLocaleDateString('en-PH', {
        month: 'short', day: 'numeric', timeZone: 'UTC',
    });
const pct = (value: number | null) =>
    value === null ? '—' : new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 }).format(value) + '%';

const titleCase = (value: string) => value.toLocaleLowerCase('en-PH').replace(/(^|[\s/-])(\p{L})/gu, (_, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase('en-PH'));

const field = 'min-w-0 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring';
const primary = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-[#11166B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#252b85] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#424bb2] dark:hover:bg-[#515bc4]';
const secondary = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50';

const blankRow = (): PlanRow => ({
    key: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
    activity_name: '',
    planned_start_date: '',
    planned_end_date: '',
    weight: '',
});

export default function ProjectActivityGantt({
    projectId, canManage = false, defaultExpanded = false,
}: Props) {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [chart, setChart] = useState<Chart | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [editing, setEditing] = useState(false);
    const [rows, setRows] = useState<PlanRow[]>([]);
    const [openRow, setOpenRow] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setChart(null);
        setEditing(false);
        setRows([]);
        setOpenRow(null);
        setErrors({});
    }, [projectId]);

    useEffect(() => {
        if (!expanded || projectId <= 0) return;
        const controller = new AbortController();

        setLoading(true);
        setLoadError('');

        fetch('/service-reports/projects/' + projectId + '/gantt', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Unable to load the project activity plan.');
                const result: Chart = await response.json();
                if (!controller.signal.aborted) setChart(result);
            })
            .catch((error: Error) => {
                if (error.name !== 'AbortError') {
                    setChart(null);
                    setLoadError(error.message || 'Unable to load project progress.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [projectId, expanded, refresh]);

    const timeline = useMemo(() => {
        const activities = chart?.activities ?? [];
        if (!activities.length) return null;
        const start = Math.min(...activities.map((a) => stamp(a.planned_start_date)));
        const end = Math.max(...activities.map((a) => stamp(a.planned_end_date))) + day;
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
        return { start, end, span: end - start };
    }, [chart]);

    const weightSum = rows.reduce((sum, row) => {
        const n = Number(row.weight);
        return sum + (Number.isFinite(n) ? Math.round(n * 10000) : 0);
    }, 0);

    function editPlan() {
        if (!chart || !canManage) return;
        const initialRows = chart.activities.length
            ? chart.activities.map((a) => ({
                key: String(a.id),
                id: a.id,
                activity_name: titleCase(a.activity_name),
                planned_start_date: a.planned_start_date,
                planned_end_date: a.planned_end_date,
                weight: String(a.weight),
            }))
            : [blankRow()];
        setRows(initialRows);
        setOpenRow(chart.activities.length ? null : initialRows[0].key);
        setErrors({});
        setEditing(true);
    }

    function changeRow(key: string, changes: Partial<PlanRow>) {
        setRows((old) => old.map((row) => row.key === key ? { ...row, ...changes } : row));
    }

    function addRow() {
        const row = blankRow();
        setRows((old) => [...old, row]);
        setOpenRow(row.key);
    }

    function rowReady(row: PlanRow) {
        const weight = Number(row.weight);
        return !!row.activity_name.trim() && !!row.planned_start_date && !!row.planned_end_date
            && row.planned_end_date >= row.planned_start_date
            && /^\d{1,3}(\.\d{1,4})?$/.test(row.weight) && weight > 0 && weight <= 100;
    }

    function savePlan() {
        if (!canManage || saving) return;
        const nextErrors: Record<string, string> = {};

        rows.forEach((row, i) => {
            if (!row.activity_name.trim()) nextErrors['activities.' + i + '.activity_name'] = 'Enter an activity name.';
            if (!row.planned_start_date) nextErrors['activities.' + i + '.planned_start_date'] = 'Select a start date.';
            if (!row.planned_end_date || row.planned_end_date < row.planned_start_date) {
                nextErrors['activities.' + i + '.planned_end_date'] = 'Select a valid end date.';
            }
            const n = Number(row.weight);
            if (!/^\d{1,3}(\.\d{1,4})?$/.test(row.weight) || !Number.isFinite(n) || n <= 0 || n > 100) {
                nextErrors['activities.' + i + '.weight'] = 'Enter a weight greater than 0 and up to 100.';
            }
        });

        if (rows.length && weightSum !== 1_000_000) nextErrors.activities = weightSum > 1_000_000
            ? 'Total activity weight cannot exceed 100%.' : 'Activity weights must total exactly 100%.';
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            const firstInvalid = rows.findIndex((_, i) => Object.keys(nextErrors).some((key) => key.startsWith('activities.' + i + '.')));
            if (firstInvalid >= 0) setOpenRow(rows[firstInvalid].key);
            return;
        }

        setSaving(true);
        router.put('/service-reports/projects/' + projectId + '/plan', {
            activities: rows.map((row) => ({
                id: row.id ?? null,
                activity_name: titleCase(row.activity_name.trim()),
                planned_start_date: row.planned_start_date,
                planned_end_date: row.planned_end_date,
                weight: row.weight,
            })),
        }, {
            preserveScroll: true,
            preserveState: true,
            onError: (serverErrors) => {
                setErrors(serverErrors as Record<string, string>);
                const firstInvalid = rows.findIndex((_, i) => Object.keys(serverErrors).some((key) => key.startsWith('activities.' + i + '.')));
                if (firstInvalid >= 0) setOpenRow(rows[firstInvalid].key);
            },
            onSuccess: () => {
                setEditing(false);
                setOpenRow(null);
                setRefresh((value) => value + 1);
            },
            onFinish: () => setSaving(false),
        });
    }

    return (
        <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
            <button
                type="button"
                className="flex w-full min-w-0 items-center justify-between gap-3 p-4 text-left transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-5"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
            >
                <span className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#11166B]/15 bg-[#11166B]/5 text-[#11166B] dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-200">
                        <CalendarDays size={19} />
                    </span>
                    <span className="min-w-0">
                        <span className="block text-sm font-bold text-foreground">Project activity schedule</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">Gantt chart · Approved daily progress</span>
                    </span>
                </span>
                {expanded ? <ChevronUp className="shrink-0 text-muted-foreground" size={18} /> : <ChevronDown className="shrink-0 text-muted-foreground" size={18} />}
            </button>

            {expanded && (
                <div className="min-w-0 border-t border-border p-4 sm:p-5">
                    {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" size={16} /> Loading activity plan…</p>}

                    {!loading && loadError && (
                        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 p-3 text-sm text-destructive">
                            <span className="flex items-center gap-2"><AlertCircle size={16} /> {loadError}</span>
                            <button type="button" className={secondary} onClick={() => setRefresh((x) => x + 1)}><RefreshCw size={14} /> Retry</button>
                        </div>
                    )}

                    {!loading && chart && (
                        <>
                            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">Weighted approved completion</p>
                                    <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{pct(chart.approved_progress)}</p>
                                    <p className="mt-1 text-xs text-muted-foreground">{chart.activities.length} planned {chart.activities.length === 1 ? 'activity' : 'activities'}</p>
                                </div>
                                {canManage && !editing && <button type="button" className={primary} onClick={editPlan}><Plus size={16} /> {chart.has_plan ? 'Edit plan' : 'Set activity plan'}</button>}
                            </div>

                            {!chart.has_plan && !editing && <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-7 text-center"><p className="text-sm font-medium text-foreground">No planned activities yet</p><p className="mt-1 text-xs text-muted-foreground">{canManage ? 'Set the activity schedule and weights to enable progress reporting.' : 'The project planner has not configured an activity plan.'}</p></div>}

                            {chart.has_plan && timeline && !editing && (
                                <div className="mb-4 min-w-0 rounded-lg border border-border">
                                    <div className="flex justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2 text-xs font-medium tabular-nums text-muted-foreground">
                                        <span>{shortDate(new Date(timeline.start).toISOString().slice(0, 10))}</span>
                                        <span>{shortDate(new Date(timeline.end - day).toISOString().slice(0, 10))}</span>
                                    </div>

                                    {chart.activities.map((a) => {
                                        const left = (stamp(a.planned_start_date) - timeline.start) / timeline.span * 100;
                                        const width = (stamp(a.planned_end_date) + day - stamp(a.planned_start_date)) / timeline.span * 100;
                                        const completed = Math.min(100, Math.max(0, a.actual_progress ?? 0));
                                        return (
                                            <div key={a.id} className="min-w-0 border-b border-border px-3 py-3 last:border-b-0 sm:px-4">
                                                <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1">
                                                    <div className="min-w-0">
                                                        <p className="break-words text-sm font-medium text-foreground">{titleCase(a.activity_name)}</p>
                                                        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{shortDate(a.planned_start_date)} – {shortDate(a.planned_end_date)} · {pct(a.weight)} weight</p>
                                                    </div>
                                                    <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">{pct(a.actual_progress)} Approved</span>
                                                </div>
                                                <div className="relative mt-3 h-4 overflow-hidden rounded bg-muted" title="Planned schedule and approved completion within the planned bar">
                                                    <div className="absolute inset-y-0 overflow-hidden rounded border border-[#11166B]/40 bg-[#11166B]/20 dark:border-indigo-400/60 dark:bg-indigo-400/20" style={{ left: left + '%', width: width + '%', minWidth: '3px' }}>
                                                        {a.actual_progress !== null && <div className="h-full rounded-sm bg-[#13803D]" style={{ width: completed + '%' }} />}
                                                    </div>
                                                </div>
                                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>Planned reported: {pct(a.planned_progress)}</span><span>Actual reported: {pct(a.actual_progress)}</span></div>
                                            </div>
                                        );
                                    })}
                                    <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border px-3 py-3 text-[11px] text-muted-foreground">
                                        <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm border border-[#11166B]/40 bg-[#11166B]/20 dark:border-indigo-400/60 dark:bg-indigo-400/20" /> Planned schedule</span>
                                        <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-[#13803D]" /> Approved completion</span>
                                    </div>
                                </div>
                            )}

                            {editing && canManage && (
                                <div className="min-w-0 rounded-lg border border-border bg-muted/20 p-3 sm:p-4">
                                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                        <div><h3 className="text-sm font-semibold text-foreground">Activity plan</h3><p className="mt-1 text-xs text-muted-foreground">Set planned dates and each activity's share of total project progress.</p></div>
                                        <button type="button" className={secondary} disabled={saving} onClick={() => setEditing(false)}><X size={14} /> Cancel</button>
                                    </div>

                                    {Object.keys(errors).length > 0 && (
                                        <div role="alert" className="mb-3 space-y-1 rounded-md border border-destructive/30 bg-background p-3 text-xs text-destructive">
                                            {Object.entries(errors).map(([key, message]) => <p key={key}>{message}</p>)}
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        {rows.map((row, i) => {
                                            const isOpen = openRow === row.key;
                                            const ready = rowReady(row);
                                            const hasError = Object.keys(errors).some((key) => key.startsWith('activities.' + i + '.'));
                                            return (
                                                <div key={row.key} className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
                                                    <button type="button" disabled={saving} aria-expanded={isOpen} onClick={() => setOpenRow(isOpen ? null : row.key)} className="flex w-full min-w-0 items-center justify-between gap-3 p-3 text-left hover:bg-muted/40">
                                                        <div className="min-w-0 flex-1">
                                                            <p className="break-words text-sm font-semibold text-foreground">{titleCase(row.activity_name.trim()) || `Activity ${i + 1}`}</p>
                                                            <p className="mt-1 text-xs text-muted-foreground">{row.planned_start_date && row.planned_end_date ? `${shortDate(row.planned_start_date)} – ${shortDate(row.planned_end_date)}` : 'Dates not set'} · {row.weight.trim() && Number.isFinite(Number(row.weight)) ? pct(Number(row.weight)) + ' weight' : 'Weight not set'}</p>
                                                        </div>
                                                        <span className={'shrink-0 text-xs font-medium ' + (hasError || !ready ? 'text-amber-700 dark:text-amber-300' : 'text-green-700 dark:text-green-300')}>{hasError ? 'Check entry' : ready ? 'Ready' : 'Incomplete'}</span>
                                                        {isOpen ? <ChevronUp size={16} className="shrink-0 text-muted-foreground" /> : <ChevronDown size={16} className="shrink-0 text-muted-foreground" />}
                                                    </button>
                                                    {isOpen && <div className="grid min-w-0 gap-3 border-t border-border p-3 sm:grid-cols-2">
                                                        <label className="min-w-0 sm:col-span-2"><span className="mb-1 block text-xs font-medium text-foreground">Activity</span><input className={field} value={row.activity_name} disabled={saving} autoCapitalize="words" onChange={(e) => changeRow(row.key, { activity_name: e.target.value })} onBlur={(e) => changeRow(row.key, { activity_name: titleCase(e.target.value) })} placeholder="Activity name" maxLength={255} /></label>
                                                        <label className="min-w-0"><span className="mb-1 block text-xs font-medium text-foreground">Start date</span><input type="date" className={field} value={row.planned_start_date} disabled={saving} onChange={(e) => changeRow(row.key, { planned_start_date: e.target.value })} /></label>
                                                        <label className="min-w-0"><span className="mb-1 block text-xs font-medium text-foreground">End date</span><input type="date" className={field} min={row.planned_start_date || undefined} value={row.planned_end_date} disabled={saving} onChange={(e) => changeRow(row.key, { planned_end_date: e.target.value })} /></label>
                                                        <label className="min-w-0"><span className="mb-1 block text-xs font-medium text-foreground">Weight (%)</span><input className={field} inputMode="decimal" value={row.weight} disabled={saving} placeholder="0–100" onChange={(e) => changeRow(row.key, { weight: e.target.value })} /></label>
                                                        <div className="flex flex-wrap items-end justify-end gap-2"><button type="button" className="inline-flex min-h-9 items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10" disabled={saving} onClick={() => { setRows((prev) => prev.filter((x) => x.key !== row.key)); setOpenRow(null); setErrors({}); }}><Trash2 size={15} /> Remove</button><button type="button" className={secondary} disabled={saving || !ready} onClick={() => setOpenRow(null)}>Done</button></div>
                                                    </div>}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                        <button type="button" disabled={saving || rows.length >= 200} className={secondary} onClick={addRow}><Plus size={15} /> Add activity</button>
                                        <p className={'text-sm font-semibold tabular-nums ' + (weightSum === 1_000_000 || rows.length === 0 ? 'text-green-700 dark:text-green-300' : 'text-amber-700 dark:text-amber-300')}>Total weight: {pct(weightSum / 10000)}</p>
                                    </div>
                                    {weightSum > 1_000_000 && <p role="alert" className="mt-2 text-xs font-medium text-destructive">Total activity weight cannot exceed 100%.</p>}
                                    <div className="mt-4 flex justify-end border-t border-border pt-3">
                                        <button type="button" className={primary} disabled={saving || weightSum > 1_000_000} onClick={savePlan}>{saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />} Save plan</button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
