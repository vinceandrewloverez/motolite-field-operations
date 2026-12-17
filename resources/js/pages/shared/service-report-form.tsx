import ProjectActivityGantt from '@/components/shared/project-activity-gantt';
import { PageContainer } from '@/components/shared/page-container';
import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays,
    CheckCircle2, ClipboardCheck, Clock3, FilePlus2, FileText, Filter,
    Download, Eye, Loader2, Pencil, RefreshCw, Search, X, Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

type ReportType = 'daily' | 'commissioning';
type Status = 'draft' | 'submitted' | 'returned' | 'approved';

type Project = {
    id: number;
    project_code: string;
    project_name: string | null;
    client_name: string | null;
    job_type: string | null;
};
type Deployment = {
    id: number;
    project_id: number;
    deployment_code: string;
    foreman_name: string | null;
    status: string;
    working_dates: string[];
};
type Report = {
    id: number;
    reference_number: string;
    project_id: number;
    deployment_id: number | null;
    project_code: string | null;
    project_name: string | null;
    client_name: string | null;
    job_type: string | null;
    foreman_name: string | null;
    creator_name: string | null;
    report_type: ReportType;
    report_title: string;
    report_date: string;
    sequence: number;
    revision: number;
    status: Status;
    status_label: string;
    overall_outcome: string | null;
    show_url: string;
    signed_pdf?: { preview_url: string; download_url: string } | null;
};
type Filters = {
    project?: string | null;
    status?: Status | null;
    type?: ReportType | null;
    search?: string | null;
};
type Props = {
    role: 'project_planner' | 'foreman';
    today: string;
    filters: Filters;
    counts: Record<Status | 'total', number>;
    projects: Project[];
    deployments: Deployment[];
    reports: {
        data: Report[];
        total: number;
        current_page: number;
        last_page: number;
        from: number | null;
        to: number | null;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
};

const field = 'min-w-0 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#11166B] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#252b85] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#424bb2] dark:hover:bg-[#515bc4]';
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50';

const statusTone: Record<Status, string> = {
    draft: 'border-border bg-muted text-muted-foreground',
    submitted: 'border-[#11166B]/20 bg-[#11166B]/5 text-[#11166B] dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-200',
    returned: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-300',
    approved: 'border-green-200 bg-green-50 text-green-800 dark:border-green-700/50 dark:bg-green-950/30 dark:text-green-300',
};
const fmtDate = (date: string) => new Date(date + 'T00:00:00Z').toLocaleDateString('en-PH', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
});
const projectLabel = (project: Project) => project.project_name || project.client_name || project.project_code;
const reportProject = (report: Report) => report.project_name || report.client_name || report.project_code || 'Project';

function StatusPill({ report }: { report: Report }) {
    const Icon = report.status === 'approved' ? CheckCircle2 : report.status === 'returned' ? ArrowDownRight : report.status === 'submitted' ? Clock3 : FileText;
    return <span className={'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ' + statusTone[report.status]}>
        <Icon className="shrink-0" size={13} />
        <span>{report.status === 'submitted' ? 'For review' : report.status === 'returned' ? 'Returned' : report.status === 'approved' ? 'Approved' : 'Draft'}</span>
    </span>;
}

function ReportAction({ report, planner, onOpenReport }: { report: Report; planner: boolean; onOpenReport?:(id:number)=>void }) {
    const editable = report.status === 'draft' || report.status === 'returned';
    const review = planner && report.status === 'submitted';
    const Icon = editable ? Pencil : review ? ClipboardCheck : ArrowUpRight;
    const filed = report.status === 'submitted' || report.status === 'approved';
    const action = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
    return <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Link href={report.show_url} className={action} onClick={e=>{if(onOpenReport){e.preventDefault();onOpenReport(report.id);}}}>
            <Icon size={14} /> {editable ? 'Continue' : review ? 'Review' : 'View'}
        </Link>
        {filed && report.signed_pdf && <>
            <a href={report.signed_pdf.preview_url} target="_blank" rel="noopener noreferrer" className={action} title="Preview signed internal PDF" aria-label="Preview signed internal PDF">
                <Eye size={15} /> Preview PDF
            </a>
            <a href={report.signed_pdf.download_url} className={action} title="Download signed internal PDF" aria-label="Download signed internal PDF">
                <Download size={15} /> Download PDF
            </a>
        </>}
        {filed && !report.signed_pdf && <span className="text-xs text-muted-foreground" title="Open the report to finalize its signed PDF">PDF pending</span>}
    </div>;
}

export default function ServiceReports({ role, today, filters, counts, projects, deployments, reports, embedded=false, onOpenReport, onStartReport, onFilter }: Props & {embedded?:boolean; onOpenReport?:(id:number)=>void; onStartReport?:(data:{project_id:number;deployment_id:number|null;report_type:ReportType;report_date:string})=>void; onFilter?:(filters:Record<string,string>)=>void}) {
    const planner = role === 'project_planner';
    const base = planner ? '/planner/service-reports' : '/foreman/service-reports';
    const [search, setSearch] = useState(filters.search ?? '');
    const [project, setProject] = useState(filters.project ?? '');
    const [status, setStatus] = useState<Status | ''>(filters.status ?? '');
    const [type, setType] = useState<ReportType | ''>(filters.type ?? '');

    const selectedProject = projects.find((p) => String(p.id) === project || p.project_code === project);
    const selectedProjectId = selectedProject?.id;
    const [ganttId, setGanttId] = useState<number | null>(selectedProjectId ?? null);
    const [modal, setModal] = useState(false);
    const dialog = useRef<HTMLDialogElement>(null);
    const [newType, setNewType] = useState<ReportType>('daily');
    const [newProject, setNewProject] = useState('');
    const [newDeployment, setNewDeployment] = useState('');
    const [newDate, setNewDate] = useState('');
    const [starting, setStarting] = useState(false);
    const [startErrors, setStartErrors] = useState<Record<string, string>>({});

    // Inertia history and the browser back-forward cache can restore old list
    // props after a review. Revalidate the list and counts from the server on
    // entry, and when a cached document is restored. Keep filters and scroll.
    useEffect(() => {
        const refreshDirectory = () => {
            if (document.visibilityState !== 'visible') return;
            if (embedded) return;
             router.reload({ only: ['reports', 'counts'], headers: { 'Cache-Control': 'no-cache' } });
        };
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) refreshDirectory();
        };
        refreshDirectory();
        window.addEventListener('pageshow', onPageShow);
        document.addEventListener('visibilitychange', refreshDirectory);
        return () => {
            window.removeEventListener('pageshow', onPageShow);
            document.removeEventListener('visibilitychange', refreshDirectory);
        };
    }, []);

    useEffect(() => {
        setSearch(filters.search ?? '');
        setProject(filters.project ?? '');
        setStatus(filters.status ?? '');
        setType(filters.type ?? '');
    }, [filters.search, filters.project, filters.status, filters.type]);

    useEffect(() => {
        if (selectedProjectId !== undefined) setGanttId(selectedProjectId);
    }, [selectedProjectId]);

    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        if (modal && !element.open) element.showModal();
        else if (!modal && element.open) element.close();
    }, [modal]);

    function apply(next: Partial<{ search: string; project: string; status: Status | ''; type: ReportType | '' }> = {}) {
        const values = { search: search.trim(), project, status, type, ...next };
        const query: Record<string, string> = {};
        Object.entries(values).forEach(([key, value]) => { if (value) query[key] = value; });
        if(onFilter){onFilter(query);return;}
        router.get(base, query, { preserveState: true, preserveScroll: true, replace: true });
    }

    function clearFilters() {
        setSearch(''); setProject(''); setStatus(''); setType('');
        if(onFilter){onFilter({});return;}
        router.get(base, {}, { preserveState: true, preserveScroll: true, replace: true });
    }

    function openNew() {
        setNewType('daily');
        setNewProject(selectedProject ? String(selectedProject.id) : projects.length === 1 ? String(projects[0].id) : '');
        setNewDeployment('');
        setNewDate('');
        setStartErrors({});
        setStarting(false);
        setModal(true);
    }

    const candidates = deployments.filter((d) => String(d.project_id) === newProject
        && (newType === 'commissioning' || d.working_dates.some((date) => date <= today)));
    const requireDeployment = newType === 'daily' || !planner;
    const deploymentId = newDeployment || (requireDeployment && candidates.length === 1 ? String(candidates[0].id) : '');
    const chosenDeployment = candidates.find((d) => String(d.id) === deploymentId);
    const workingDates = [...new Set(chosenDeployment?.working_dates ?? [])].filter((date) => date <= today).sort().reverse();
    const date = newType === 'commissioning'
        ? newDate || today
        : workingDates.includes(newDate) ? newDate : workingDates.includes(today) && !newDate ? today : '';
    const canStart = Boolean(newProject && date && date <= today && (!requireDeployment || chosenDeployment));

    function start(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!canStart || starting) return;
        setStartErrors({});
        if(onStartReport){onStartReport({project_id:Number(newProject),deployment_id:chosenDeployment?.id??null,report_type:newType,report_date:date});setModal(false);return;}
        setStarting(true);
        router.post('/service-reports', {
            project_id: Number(newProject),
            deployment_id: chosenDeployment?.id ?? null,
            report_type: newType,
            report_date: date,
        }, {
            preserveScroll: true,
            onError: (errors) => setStartErrors(errors as Record<string, string>),
            onSuccess: () => setModal(false),
            onFinish: () => setStarting(false),
        });
    }

    const metrics = [
        { key: 'total', label: 'All reports', value: counts.total, icon: FileText, tone: 'text-foreground' },
        { key: 'draft', label: 'Drafts', value: counts.draft, icon: Pencil, tone: 'text-muted-foreground' },
        { key: 'submitted', label: planner ? 'For review' : 'Submitted', value: counts.submitted, icon: Clock3, tone: 'text-[#11166B] dark:text-indigo-300' },
        { key: 'returned', label: 'For correction', value: counts.returned, icon: ArrowDownRight, tone: 'text-amber-700 dark:text-amber-300' },
        { key: 'approved', label: 'Approved', value: counts.approved, icon: CheckCircle2, tone: 'text-green-700 dark:text-green-300' },
    ] as const;

    const Wrapper = embedded ? "div" : PageContainer;
    return (
        <>
            {!embedded && <Head title="Service Reports" />}
            <Wrapper>
                <div className="flex min-w-0 flex-wrap items-end justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Service Reports</h1>
                        <p className="mt-1 text-sm text-muted-foreground">{planner ? 'Review field documentation and manage project activity progress.' : 'Record daily work, commissioning checks and service outcomes.'}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className={secondary} onClick={() => window.location.reload()} title="Reload the latest reports and status from the server">
                            <RefreshCw size={16} /> Refresh
                        </button>
                        <button type="button" className={primary} onClick={openNew}><FilePlus2 size={17} /> New report</button>
                    </div>
                </div>

                <section className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-5" aria-label="Report totals">
                    {metrics.map(({ key, label, value, icon: Icon, tone }) => (
                        <button type="button" key={key} aria-pressed={key === 'total' ? status === '' : status === key}
                            onClick={() => {
                                const selected = key === 'total' ? '' : key;
                                setStatus(selected);
                                apply({ status: selected });
                            }}
                            className={'min-w-0 rounded-lg border bg-card p-3 text-left transition hover:border-[#11166B]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4 ' + ((key === 'total' ? status === '' : status === key) ? 'border-[#11166B]/50 dark:border-indigo-400/70' : 'border-border')}>
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                                <Icon size={17} className={'shrink-0 ' + tone} />
                            </div>
                            <p className={'mt-2 text-2xl font-bold tabular-nums ' + tone}>{value}</p>
                        </button>
                    ))}
                </section>

                <section className="min-w-0 rounded-xl border border-border bg-card">
                    <div className="flex min-w-0 flex-wrap items-end justify-between gap-3 border-b border-border p-4">
                        <div><h2 className="text-sm font-semibold text-foreground">Project activity plan</h2><p className="mt-0.5 text-xs text-muted-foreground">Select a project to view its approved progress.</p></div>
                        <select aria-label="Project activity plan" className={field + ' sm:max-w-sm'} value={ganttId ?? ''} onChange={(e) => setGanttId(e.target.value ? Number(e.target.value) : null)}>
                            <option value="">Select project</option>
                            {projects.map((p) => <option key={p.id} value={p.id}>{p.project_code} · {projectLabel(p)}</option>)}
                        </select>
                    </div>
                    {ganttId !== null && <div className="p-3 sm:p-4"><ProjectActivityGantt key={ganttId} projectId={ganttId} canManage={planner} defaultExpanded /></div>}
                </section>

                <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
                    <div className="border-b border-border p-4">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-foreground">Report directory</h2>
                            <span className="text-xs tabular-nums text-muted-foreground">{reports.total} {reports.total === 1 ? 'record' : 'records'}</span>
                        </div>
                        <form className="grid min-w-0 gap-2 md:grid-cols-2 2xl:grid-cols-[minmax(180px,1.5fr)_minmax(150px,1fr)_minmax(115px,.8fr)_minmax(145px,.8fr)_auto]" onSubmit={(e) => { e.preventDefault(); apply(); }}>
                            <label className="relative min-w-0"><Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-muted-foreground" /><input className={field + ' pl-9'} aria-label="Search reports" placeholder="Search report, client, project…" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={150} /></label>
                            <select className={field} aria-label="Project" value={selectedProject?.project_code ?? project} onChange={(e) => setProject(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.project_code}>{p.project_code} · {projectLabel(p)}</option>)}</select>
                            <select className={field} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status | '')}><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">For review</option><option value="returned">Returned</option><option value="approved">Approved</option></select>
                            <select className={field} aria-label="Report type" value={type} onChange={(e) => setType(e.target.value as ReportType | '')}><option value="">All report types</option><option value="daily">Daily</option><option value="commissioning">Commissioning</option></select>
                            <div className="flex gap-2">
                                <button type="submit" className={secondary + ' flex-1'}><Filter size={15} /> Apply</button>
                                <button type="button" onClick={clearFilters} className={secondary} aria-label="Clear filters"><X size={16} /></button>
                            </div>
                        </form>
                    </div>

                    {reports.data.length === 0 ? (
                        <div className="px-4 py-14 text-center">
                            <FileText size={36} strokeWidth={1.4} className="mx-auto mb-3 text-muted-foreground" />
                            <p className="text-sm font-semibold text-foreground">No reports found</p>
                            <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">{search || project || status || type ? 'Try changing the report filters.' : 'Create a daily or commissioning report to begin.'}</p>
                            {!(search || project || status || type) && <button type="button" className={primary + ' mt-4'} onClick={openNew}><FilePlus2 size={15} /> New report</button>}
                        </div>
                    ) : (
                        <>
                            <div className="hidden overflow-x-auto xl:block">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
                                        <tr><th className="px-4 py-3 font-medium">Report</th><th className="px-4 py-3 font-medium">Project</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Assigned foreman</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {reports.data.map((r) => <tr key={r.id} className="transition hover:bg-muted/25">
                                            <td className="px-4 py-4"><Link className="font-semibold text-[#11166B] hover:underline dark:text-indigo-300" href={r.show_url} onClick={e=>{if(onOpenReport){e.preventDefault();onOpenReport(r.id);}}}>{r.reference_number}</Link><p className="mt-1 text-xs text-muted-foreground">{r.report_title} · Rev. {r.revision}</p></td>
                                            <td className="max-w-56 px-4 py-4"><p className="break-words font-medium text-foreground">{reportProject(r)}</p><p className="mt-1 text-xs text-muted-foreground">{r.project_code ?? '—'}</p></td>
                                            <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums text-muted-foreground">{fmtDate(r.report_date)}</td>
                                            <td className="px-4 py-4 text-sm text-foreground">{r.foreman_name ?? '—'}</td>
                                            <td className="px-4 py-4"><StatusPill report={r} /></td>
                                            <td className="px-4 py-4 text-right"><ReportAction report={r} planner={planner} onOpenReport={onOpenReport} /></td>
                                        </tr>)}
                                    </tbody>
                                </table>
                            </div>
                            <div className="divide-y divide-border xl:hidden">
                                {reports.data.map((r) => <article key={r.id} className="min-w-0 p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0"><Link href={r.show_url} onClick={e=>{if(onOpenReport){e.preventDefault();onOpenReport(r.id);}}} className="break-all text-sm font-semibold text-[#11166B] dark:text-indigo-300">{r.reference_number}</Link><p className="mt-1 text-xs text-muted-foreground">{r.report_title} · Rev. {r.revision}</p></div>
                                        <StatusPill report={r} />
                                    </div>
                                    <p className="mt-3 break-words text-sm font-medium text-foreground">{reportProject(r)}</p>
                                    <p className="mt-1 text-xs text-muted-foreground">{r.project_code} · {fmtDate(r.report_date)}</p>
                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="break-words text-xs text-muted-foreground">{r.foreman_name || 'Foreman not recorded'}</span><ReportAction report={r} planner={planner} onOpenReport={onOpenReport} /></div>
                                </article>)}
                            </div>
                        </>
                    )}

                    {reports.total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3 sm:px-4">
                        <p className="text-xs tabular-nums text-muted-foreground">{reports.from ?? 0}–{reports.to ?? 0} of {reports.total} reports</p>
                        <div className="flex items-center gap-2">
                            {reports.prev_page_url ? <Link href={reports.prev_page_url} className={secondary} preserveScroll><ArrowLeft size={14} /><span className="hidden sm:inline">Previous</span></Link> : <button className={secondary} type="button" disabled aria-label="Previous page"><ArrowLeft size={14} /></button>}
                            <span className="text-xs tabular-nums text-muted-foreground">{reports.current_page} / {reports.last_page}</span>
                            {reports.next_page_url ? <Link href={reports.next_page_url} className={secondary} preserveScroll><span className="hidden sm:inline">Next</span><ArrowRight size={14} /></Link> : <button className={secondary} type="button" disabled aria-label="Next page"><ArrowRight size={14} /></button>}
                        </div>
                    </div>}
                </section>

                <dialog ref={dialog} aria-labelledby="new-report-title" onClose={() => setModal(false)} onCancel={(event) => { if (starting) event.preventDefault(); else setModal(false); }}
                    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_24px)] max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/60">
                    <form onSubmit={start}>
                        <div className="flex items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
                            <div><h2 id="new-report-title" className="text-lg font-bold text-foreground">Start a service report</h2><p className="mt-1 text-xs text-muted-foreground">Choose the report type, project and service date.</p></div>
                            <button type="button" className="rounded-md p-2 text-muted-foreground hover:bg-muted" aria-label="Close" disabled={starting} onClick={() => setModal(false)}><X size={20} /></button>
                        </div>
                        <div className="space-y-5 p-4 sm:p-5">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Report type">
                                {([
                                    { value: 'daily', title: 'Daily service report', detail: 'Work performed, crew and daily progress.', icon: CalendarDays },
                                    { value: 'commissioning', title: 'Commissioning report', detail: 'System readings, tests and thermal scan.', icon: Zap },
                                ] as const).map(({ value, title, detail, icon: Icon }) => <button key={value} type="button" aria-pressed={newType === value} disabled={starting} onClick={() => { setNewType(value); setNewDeployment(''); setNewDate(''); setStartErrors({}); }} className={'min-w-0 rounded-lg border p-3 text-left transition ' + (newType === value ? 'border-[#11166B] bg-[#11166B]/5 ring-1 ring-[#11166B]/20 dark:border-indigo-400 dark:bg-indigo-400/10' : 'border-border hover:bg-muted')}>
                                    <div className="flex items-center justify-between gap-2"><Icon size={19} className="text-[#11166B] dark:text-indigo-300" />{newType === value && <CheckCircle2 size={16} className="text-[#11166B] dark:text-indigo-300" />}</div>
                                    <p className="mt-2 text-sm font-semibold text-foreground">{title}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p>
                                </button>)}
                            </div>

                            {Object.keys(startErrors).length > 0 && <div role="alert" className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{Object.entries(startErrors).map(([key, message]) => <p key={key}>{message}</p>)}</div>}

                            <label className="block min-w-0">
                                <span className="mb-1.5 block text-sm font-medium text-foreground">Project <span className="text-destructive">*</span></span>
                                <select className={field} required disabled={starting} value={newProject} onChange={(e) => { setNewProject(e.target.value); setNewDeployment(''); setNewDate(''); setStartErrors({}); }}>
                                    <option value="">Select a project</option>
                                    {projects.map((p) => <option key={p.id} value={p.id}>{p.project_code} · {projectLabel(p)}</option>)}
                                </select>
                            </label>

                            {newProject && <label className="block min-w-0">
                                <span className="mb-1.5 block text-sm font-medium text-foreground">Deployment {requireDeployment ? <span className="text-destructive">*</span> : <span className="text-xs text-muted-foreground">(optional)</span>}</span>
                                <select className={field} required={requireDeployment} disabled={starting} value={deploymentId} onChange={(e) => { setNewDeployment(e.target.value); setNewDate(''); }}>
                                    <option value="">{requireDeployment ? 'Select a deployment' : 'Project-level commissioning'}</option>
                                    {candidates.map((d) => <option key={d.id} value={d.id}>{d.deployment_code}{d.foreman_name ? ' · ' + d.foreman_name : ''}</option>)}
                                </select>
                                {requireDeployment && candidates.length === 0 && <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">{newType === 'daily' ? 'No confirmed working dates are available for this project.' : 'No assigned confirmed deployment is available.'}</p>}
                            </label>}

                            <label className="block min-w-0">
                                <span className="mb-1.5 block text-sm font-medium text-foreground">Service date <span className="text-destructive">*</span></span>
                                {newType === 'daily' ? <select className={field} required disabled={starting || !chosenDeployment || !workingDates.length} value={date} onChange={(e) => setNewDate(e.target.value)}>
                                    <option value="">Select a scheduled working day</option>
                                    {workingDates.map((d) => <option key={d} value={d}>{fmtDate(d)}{d === today ? ' · Today' : ''}</option>)}
                                </select> : <input type="date" className={field} required disabled={starting} value={date} max={today} onChange={(e) => setNewDate(e.target.value)} />}
                            </label>

                            {newType === 'daily' && <p className="text-xs leading-relaxed text-muted-foreground">One daily report per project and working date. If a report already exists, the system opens that record instead of creating a duplicate.</p>}
                        </div>
                        <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-muted/20 p-4 sm:p-5">
                            <button type="button" className={secondary} onClick={() => setModal(false)} disabled={starting}>Cancel</button>
                            <button type="submit" className={primary} disabled={!canStart || starting}>{starting ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />} Continue</button>
                        </div>
                    </form>
                </dialog>
            </Wrapper>
        </>
    );
}
