
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import {
    Plus,
    Search,
    Eye,
    MoreVertical,
    History,
    Pencil,
    ArrowLeft,
    FolderOpen,
    FolderKanban,
    CalendarDays,
    CheckCircle2,
    X,
    FileText,
    FileSpreadsheet,
    ClipboardList,
    Clock,
    AlertTriangle,
    Lock,
    RefreshCw,
    LayoutGrid,
    MapPin,
    ArrowRight,
    List,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Card } from '@/components/ui/card';

import ProjectForm, {
    emptyProject,
    type ProjectFormData,
    type ProjectOptions,
} from '@/components/projects/project-form';

import ProjectLifecycle from '@/components/projects/project-lifecycle';

type Project = {
    id: number;
    status: string;
    current_stage: string;
    hold_reason: string | null;
    held_at: string | null;
    status_before_hold?: string | null;
    progress: number;
    documents_count: number;
    bom_ready?: boolean;
    active_bom_count?: number;
    material_count?: number;
    plans_uploaded?: boolean;
    start_date?: string | null;
    target_date?: string | null;
    created_at: string;
    creator: {
        id: number;
        name: string;
    } | null;
} & {
    [K in keyof ProjectFormData]: string | null;
};

type PageProps = {
    next_project_code: string;
    projects: Project[];
    options: ProjectOptions & {
        stages: {
            value: string;
            label: string;
            roles: string[];
        }[];
    };
};

type Mode = 'list' | 'create' | 'edit' | 'view';

const statusStyles: Record<string, string> = {
    planned:
        'bg-muted text-muted-foreground',

    mobilizing:
        'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',

    ongoing:
        'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',

    on_hold:
        'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',

    delayed:
        'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',

    completed:
        'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
};

export default function PlannerProjects() {
    const { projects, options, next_project_code } =
        usePage<PageProps>().props;

    const { url } = usePage();
    const params = new URLSearchParams(url.split('?')[1] ?? '');
    const initialProject = projects.find(p => String(p.id) === params.get('project')) ?? null;
    const [mode, setMode] = useState<Mode>(initialProject ? 'view' : 'list');

    const [selectedId, setSelectedId] = useState<number | null>(initialProject?.id ?? null);
    const selected = projects.find(p => p.id === selectedId) ?? null;

    const [search, setSearch] = useState('');
    const [directoryView, setDirectoryView] = useState<'list' | 'card'>('card');

    const [statusFilter, setStatusFilter] =
        useState(params.get('status') ?? 'all');
    const [classification, setClassification] = useState('all');
    const [stage, setStage] = useState('all');

    const [notice, setNotice] = useState('');

    const form = useForm<ProjectFormData>({
        ...emptyProject,
    });

    const filteredProjects = projects.filter((project) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            project.project_code,
            project.project_name,
            project.client_name,
            project.client_branch,
            project.city,
            project.province,
            project.cluster,
        ].some((value) =>
            String(value ?? '')
                .toLowerCase()
                .includes(query),
        );

        const matchesStatus =
            statusFilter === 'all' ||
            project.status === statusFilter;

        return matchesSearch && matchesStatus && (classification === 'all' || project.classification?.toLowerCase() === classification) && (stage === 'all' || project.current_stage === stage);
    });

    function stageLabel(stage: string) {
        return (
            options.stages?.find(
                (item) => item.value === stage,
            )?.label ??
            (stage ?? '').replaceAll('_', ' ')
        );
    }

    useEffect(() => {
        const query = new URLSearchParams(url.split('?')[1] ?? '');
        setStatusFilter(query.get('status') ?? 'all');
        const project = projects.find(p => String(p.id) === query.get('project'));
        if (project) { setSelectedId(project.id); setMode('view'); }
    }, [url]);

    function openCreate() {
        form.clearErrors();
        form.setData({
            ...emptyProject,
            project_code: next_project_code,
        });

        setSelectedId(null);
        setNotice('');
        setMode('create');
    }

    function openEdit(project: Project) {
        form.clearErrors();

        const values = Object.fromEntries(
            Object.keys(emptyProject).map((key) => [
                key,
                String(
                    project[key as keyof ProjectFormData] ?? '',
                ),
            ]),
        ) as ProjectFormData;

        form.setData(values);
        setSelectedId(project.id);
        setNotice('');
        setMode('edit');
    }

    function openView(project: Project) {
        setSelectedId(project.id);
        setMode('view');
    }

    function backToList() {
        setMode('list');
        setSelectedId(null);

        form.clearErrors();
        form.reset();
        if (params.has('project')) router.get('/planner/projects', {}, { preserveState: true, replace: true });
    }

    function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        if (mode === 'create') {
            form.post('/planner/projects', {
                preserveScroll: true,

                onSuccess: () => {
                    setNotice(
                        'Project registered successfully. Awaiting design documentation.',
                    );

                    backToList();
                },
            });
        }

        if (mode === 'edit' && selected) {
            form.put(
                `/planner/projects/${selected.id}`,
                {
                    preserveScroll: true,

                    onSuccess: () => {
                        setNotice(
                            'Project updated successfully.',
                        );

                        backToList();
                    },
                },
            );
        }
    }

    return (
        <>
            <Head title="Projects" />

            <PageContainer>

                {/* SUCCESS NOTIFICATION */}

                {notice && (
                    <div
                        role="status"
                        className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
                    >
                        <div className="flex items-center gap-2">
                            <CheckCircle2 size={16} />
                            {notice}
                        </div>

                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Dismiss notification"
                            onClick={() => setNotice('')}
                        >
                            <X size={16} />
                        </Button>
                    </div>
                )}

                {/* CREATE AND EDIT PROJECT */}

                {(mode === 'create' ||
                    mode === 'edit') && (
                    <>
                        <div>
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={form.processing}
                                onClick={backToList}
                            >
                                <ArrowLeft size={16} />
                                Back to Projects
                            </Button>
                        </div>

                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight">
                                {mode === 'create'
                                    ? 'Register New Project'
                                    : 'Edit Project'}
                            </h1>

                            <p className="mt-1 text-sm text-muted-foreground">
                                {mode === 'create'
                                    ? 'Enter the project information and deployment requirements.'
                                    : 'Update the registered project information.'}
                            </p>
                        </div>

                        <ProjectForm
                            data={form.data}
                            errors={form.errors}
                            options={options}
                            processing={form.processing}
                            editing={mode === 'edit'}
                            onChange={(key, value) =>
                                form.setData(key, value)
                            }
                            onSubmit={handleSubmit}
                            onCancel={backToList}
                        />
                    </>
                )}

                {/* PROJECT DETAILS */}

                {mode === 'view' && selected && (
                    <div className="space-y-5">

                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={backToList}
                        >
                            <ArrowLeft size={16} />
                            Back to Projects
                        </Button>

                        {/* PROJECT HEADER */}

                        <section className="rounded-lg border bg-card p-5 text-card-foreground">

                            <div className="flex flex-wrap items-start justify-between gap-4">

                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {selected.project_code}
                                    </p>

                                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                                        {selected.project_name}
                                    </h1>

                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {selected.client_name}
                                        {' · '}
                                        {[
                                            selected.city,
                                            selected.province,
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">

                                    <StatusBadge
                                        status={selected.status}
                                        label={
                                            options.statuses[
                                                selected.status
                                            ] ?? selected.status
                                        }
                                    />

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            openEdit(selected)
                                        }
                                    >
                                        <Pencil size={14} />
                                        Edit Project
                                    </Button>

                                </div>
                            </div>

                            <div
                                className="mt-5 grid gap-3"
                                style={{
                                    gridTemplateColumns:
                                        'repeat(auto-fit, minmax(160px, 1fr))',
                                }}
                            >
                                <InfoCard
                                    label="Current Stage"
                                    value={stageLabel(
                                        selected.current_stage,
                                    )}
                                />

                                <InfoCard
                                    label="Project Progress"
                                    value={`${selected.progress}%`}
                                />

                                <InfoCard
                                    label="Attached Documents"
                                    value={String(
                                        selected.documents_count,
                                    )}
                                />
                            </div>
                        </section>

                        {selected.status === 'on_hold' && <ProjectHoldNotice project={selected} statuses={options.statuses} />}

                        {/* PROJECT LIFECYCLE */}

                        <ProjectLifecycle
                            currentStage={
                                selected.current_stage
                            }
                            status={selected.status}
                            holdReason={
                                selected.hold_reason
                            }
                        />

                        <section className="rounded-lg border bg-card p-5">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold">Design Documentation</h2>
                                    <p className="mt-1 text-xs text-muted-foreground">Read-only documentation from Survey &amp; Design.</p>
                                </div>
                                <Button variant="outline" size="sm" onClick={() => router.reload({ only: ['projects'] })}>Refresh</Button>
                            </div>
                            <div className="divide-y rounded-md border">
                                <div className="flex items-center gap-3 p-4">
                                    <FileSpreadsheet size={24} className="shrink-0 text-emerald-600" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium">Bill of Materials</p>
                                        <p className="mt-1 text-xs text-muted-foreground">{selected.material_count ?? 0} material records · {selected.active_bom_count ?? 0} active BOMs</p>
                                    </div>
                                    <DocumentationStatus ready={selected.bom_ready} />
                                </div>
                                <div className="flex items-center gap-3 p-4">
                                    <FileText size={24} className="shrink-0 text-muted-foreground" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium">Plans &amp; Drawings</p>
                                        <p className="mt-1 text-xs text-muted-foreground">Technical project documentation</p>
                                    </div>
                                    <DocumentationStatus ready={selected.plans_uploaded} />
                                </div>
                            </div>
                        </section>
                        <section className="rounded-lg border bg-card p-5">
                            <h2 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={17}/> Material Requisition</h2>
                            <p className="mt-1 text-xs text-muted-foreground">Prepare material requirements for Warehouse processing.</p>
                            <div className="mt-4 rounded-md border bg-muted/30 p-4 text-sm">
                                {selected.bom_ready === undefined ? 'BOM readiness is unavailable. Verify the Planner controller.' : !selected.bom_ready ? 'Awaiting a confirmed active BOM with saved materials.' : selected.status === 'on_hold' || selected.status === 'completed' ? 'Requisition creation is unavailable for the current project status.' : selected.current_stage === 'design_documentation' ? 'BOM available. Awaiting lifecycle synchronization.' : selected.current_stage === 'material_requisition' ? 'BOM available. Prepare a material requisition using the active BOM. Material eligibility will be checked before submission.' : 'Review the current lifecycle stage before creating a requisition.'}
                            </div>
<div className="mt-4 flex justify-end">
    <Button asChild>
        <Link href={`/planner/projects/${selected.id}/requisitions`}>
            <ClipboardList size={16}/>
            Manage Material Requisitions
        </Link>
    </Button>
</div>                        </section>

                        <section className="rounded-lg border bg-card p-5">
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                {selected.status === 'on_hold' || options.stages.findIndex(s => s.value === selected.current_stage) < options.stages.findIndex(s => s.value === 'deployment_preparation') ? <Lock size={16}/> : <ClipboardList size={16}/>}
                                Deployment Preparation
                            </h2>
                            <p className="mt-2 text-sm text-muted-foreground">
                                {selected.status === 'on_hold' ? 'Blocked until the project hold is resolved.' : selected.current_stage === 'deployment_preparation' ? 'Material fulfillment stage completed. Deployment preparation is ready; scheduling and worker assignment are not yet implemented.' : options.stages.findIndex(s => s.value === selected.current_stage) > options.stages.findIndex(s => s.value === 'deployment_preparation') ? 'Project has progressed beyond deployment preparation.' : 'Awaiting completion of material requisition and release.'}
                            </p>
                        </section>

                        {/* PROJECT INFORMATION */}

                        <section className="rounded-lg border bg-card p-5 text-card-foreground">

                            <div className="mb-5">
                                <h2 className="text-base font-semibold">
                                    Project Information
                                </h2>

                                <p className="mt-1 text-sm text-muted-foreground">
                                    Registered project details.
                                </p>
                            </div>

                            <div
                                className="grid gap-3"
                                style={{
                                    gridTemplateColumns:
                                        'repeat(auto-fit, minmax(200px, 1fr))',
                                }}
                            >
                                {Object.keys(emptyProject).map(
                                    (key) => {
                                        const field =
                                            key as keyof ProjectFormData;

                                        const value =
                                            field === 'system_type'
                                                ? options.system_types[
                                                      selected[field] ??
                                                          ''
                                                  ] ??
                                                  selected[field]
                                                : selected[field];

                                        return (
                                            <InfoCard
                                                key={key}
                                                label={key.replaceAll(
                                                    '_',
                                                    ' ',
                                                )}
                                                value={value || '—'}
                                            />
                                        );
                                    },
                                )}
                            </div>

                            <div className="mt-5 border-t pt-4 text-xs text-muted-foreground">
                                Registered by:{' '}
                                {selected.creator?.name ?? '—'}
                            </div>
                        </section>
                    </div>
                )}

                {/* PROJECT DIRECTORY */}

                {mode === 'list' && (
                    <>
                        {/* PAGE HEADER */}

                        <PageHeader
                            eyebrow="Field Operations"
                            title="Projects"
                            description="Manage registered projects and monitor their operational lifecycle."
                            actions={<Button onClick={openCreate}><Plus size={16} /> New Project</Button>}
                        />
                        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard title="Registered Projects" value={projects.length} icon={FolderKanban} description="All registered projects" />
                            <StatCard title="Ongoing Projects" value={projects.filter(p => p.status === 'ongoing').length} icon={Clock} description="Projects under execution" />
                            <StatCard title="On Hold" value={projects.filter(p => p.status === 'on_hold').length} icon={AlertTriangle} description="Projects requiring resolution" />
                            <StatCard title="Completed Projects" value={projects.filter(p => p.status === 'completed').length} icon={CheckCircle2} description="Completed projects" />
                        </section>

                        {/* PROJECT DIRECTORY TABLE */}

                        <section className="min-w-0 overflow-hidden rounded-lg border bg-card text-card-foreground">

                            {/* TABLE HEADER */}

                            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                                <div>
                                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                                        <FolderKanban size={17} className="text-muted-foreground" /> Registered Projects
                                    </h2>

                                    <p className="mt-1 text-sm text-muted-foreground">
                                        View and manage project records.
                                    </p>
                                </div>

                                <div className="flex items-center gap-3">
                                    <span className="text-xs text-muted-foreground">{projects.length} project(s)</span>
                                    <div className="flex rounded-md border p-1" role="group" aria-label="Project directory view">
                                        <Button type="button" size="sm" variant="ghost" className={directoryView === 'list' ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'text-muted-foreground'} aria-pressed={directoryView === 'list'} onClick={() => setDirectoryView('list')}><List size={16}/> List</Button>
                                        <Button type="button" size="sm" variant="ghost" className={directoryView === 'card' ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'text-muted-foreground'} aria-pressed={directoryView === 'card'} onClick={() => setDirectoryView('card')}><LayoutGrid size={16}/> Cards</Button>
                                    </div>
                                </div>

                            </div>

                            {/* SEARCH AND FILTERS */}

                            <div className="flex flex-wrap items-center gap-3 border-b p-4">

                                <div className="relative min-w-[200px] flex-1">

                                    <Search
                                        size={16}
                                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                                    />

                                    <Input
                                        value={search}
                                        onChange={(e) =>
                                            setSearch(
                                                e.target.value,
                                            )
                                        }
                                        aria-label="Search projects"
                                        placeholder="Search project, client, or site..."
                                        className="pl-9"
                                    />

                                </div>

                                <select
                                    value={statusFilter}
                                    onChange={(e) =>
                                        setStatusFilter(
                                            e.target.value,
                                        )
                                    }
                                    aria-label="Filter by status"
                                    className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                                >
                                    <option value="all">
                                        All Statuses
                                    </option>

                                    {Object.entries(
                                        options.statuses,
                                    ).map(
                                        ([value, label]) => (
                                            <option
                                                key={value}
                                                value={value}
                                            >
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </select>

                                <select aria-label="Classification" value={classification} onChange={e => setClassification(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs">
                                    <option value="all">All Classifications</option><option value="internal">Internal</option><option value="external">External</option>
                                </select>
                                <select aria-label="Lifecycle stage" value={stage} onChange={e => setStage(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs">
                                    <option value="all">All Stages</option>{options.stages?.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                                {(search ||
                                    statusFilter !== 'all' || classification !== 'all' || stage !== 'all') && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setSearch('');
                                            setStatusFilter('all');
                                            setClassification('all');
                                            setStage('all');
                                        }}
                                    >
                                        <X size={14} />
                                        Clear
                                    </Button>
                                )}

                            </div>

                            {/* TABLE */}

                            {directoryView === 'card' && filteredProjects.length > 0 ? (
                                <div className="grid grid-cols-1 gap-4 bg-muted/20 p-4 sm:grid-cols-2">
                                    {filteredProjects.map(project => (
                                        <Card key={project.id} className="min-w-0 gap-3 p-4 transition hover:shadow-md">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-xs font-medium text-muted-foreground">{project.project_code}</p>
                                                <div className="flex items-center gap-2">
                                                    <StatusBadge status={project.status} label={options.statuses[project.status] ?? project.status}/>
                                                    <ProjectActions onView={() => openView(project)} onEdit={() => openEdit(project)} />
                                                </div>
                                            </div>
                                            <div className="min-w-0">
                                                <button type="button" onClick={() => openView(project)} className="break-words text-left text-base font-semibold leading-snug text-foreground hover:underline">{project.project_name}</button>
                                                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin size={14} className="shrink-0"/>{[project.city, project.province].filter(Boolean).join(', ') || 'Location not specified'}</p>
                                                <p className="mt-1 text-xs text-muted-foreground">{project.job_type || 'Project'} · {project.cluster || 'Unassigned'}</p>
                                            </div>
                                            <div className="grid grid-cols-1 gap-3 border-t pt-3 lg:grid-cols-2">
                                                <div><p className="text-xs text-muted-foreground">Current Stage</p><p className="mt-1 text-sm font-medium">{stageLabel(project.current_stage)}</p></div>
                                                <div><p className="text-xs text-muted-foreground">Schedule</p><p className="mt-1 flex items-center gap-1.5 text-sm font-medium"><CalendarDays size={14} className="shrink-0 text-muted-foreground"/>{project.start_date && project.target_date ? `${project.start_date.slice(0,10)} – ${project.target_date.slice(0,10)}` : <span className="text-amber-600 dark:text-amber-400">Not scheduled</span>}</p></div>
                                            </div>
                                            {project.status === 'on_hold' && project.hold_reason && <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">{cleanHoldReason(project.hold_reason)}</p>}
                                            <div><div className="mb-2 flex justify-between text-xs"><span className="text-muted-foreground">Project progress</span><span className="font-medium tabular-nums">{project.progress}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-green-600" style={{width: `${Math.max(0, Math.min(100, project.progress))}%`}}/></div></div>
                                            <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2">
                                                <span className="min-w-0 break-words text-xs text-muted-foreground">{project.client_name || 'Client not specified'}</span>
                                                <Button variant="ghost" size="sm" className="shrink-0 text-[#ce1026] hover:bg-red-500/10 hover:text-foreground" onClick={() => openView(project)}>View Project <ArrowRight size={15}/></Button>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            ) : (
                            <div className="overflow-x-auto">

                                <table className="w-full text-left text-sm">

                                    <thead className="border-b bg-muted/50 text-muted-foreground">
                                        <tr>
                                            {[
                                                'Project',
                                                'Client & Site',
                                                'Current Stage',
                                                'Status',
                                                'Progress',
                                                'Schedule',
                                                'Actions',
                                            ].map((heading) => (
                                                <th
                                                    key={heading}
                                                    className="whitespace-nowrap px-4 py-3 text-xs font-medium"
                                                >
                                                    {heading}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y">

                                        {filteredProjects.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="px-4 py-16 text-center"
                                                >
                                                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted">

                                                        <FolderOpen
                                                            size={23}
                                                            className="text-muted-foreground"
                                                        />

                                                    </div>

                                                    <p className="text-sm font-semibold">
                                                        {projects.length === 0
                                                            ? 'No projects yet'
                                                            : 'No matching projects'}
                                                    </p>

                                                    <p className="mt-1 text-sm text-muted-foreground">
                                                        {projects.length === 0
                                                            ? 'Register your first project to get started.'
                                                            : 'Try adjusting your search or filters.'}
                                                    </p>

                                                    {projects.length === 0 && (
                                                        <Button
                                                            size="sm"
                                                            className="mt-4"
                                                            onClick={openCreate}
                                                        >
                                                            <Plus size={15} />
                                                            New Project
                                                        </Button>
                                                    )}

                                                </td>
                                            </tr>
                                        ) : (
                                            filteredProjects.map(
                                                (project) => (
                                                    <tr
                                                        key={project.id}
                                                        className="cursor-pointer transition hover:bg-muted/50"
                                                        onClick={() => openView(project)}
                                                    >

                                                        {/* PROJECT */}

                                                        <td className="min-w-[180px] px-4 py-3">

                                                            <p className="text-xs font-medium text-muted-foreground">
                                                                {project.project_code}
                                                            </p>

                                                            <button type="button" className="mt-1 text-left font-medium text-foreground hover:underline" onClick={e => { e.stopPropagation(); openView(project); }}>{project.project_name}</button>

                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                {project.job_type}
                                                            </p>

                                                        </td>

                                                        {/* CLIENT AND SITE */}

                                                        <td className="min-w-[140px] px-4 py-3">

                                                            <p className="text-sm font-medium">
                                                                {project.client_name}
                                                            </p>

                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                {[
                                                                    project.city,
                                                                    project.province,
                                                                ]
                                                                    .filter(Boolean)
                                                                    .join(', ')}
                                                            </p>

                                                        </td>

                                                        {/* CURRENT STAGE */}

                                                        <td className="min-w-[150px] px-4 py-3">

                                                            <p className="text-xs font-medium">
                                                                {stageLabel(
                                                                    project.current_stage,
                                                                )}
                                                            </p>

                                                            {project.status === 'on_hold' && project.hold_reason && (
                                                                <p className="mt-1 text-xs text-amber-600">
                                                                    {cleanHoldReason(project.hold_reason)}
                                                                </p>
                                                            )}

                                                        </td>

                                                        {/* STATUS */}

                                                        <td className="whitespace-nowrap px-4 py-3">

                                                            <StatusBadge
                                                                status={
                                                                    project.status
                                                                }
                                                                label={
                                                                    options.statuses[
                                                                        project.status
                                                                    ] ??
                                                                    project.status
                                                                }
                                                            />

                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                {project.cluster ||
                                                                    'Unassigned'}
                                                            </p>

                                                        </td>

                                                        {/* PROGRESS */}

                                                        <td className="min-w-[110px] px-4 py-3">

                                                            <p className="mb-1.5 text-xs font-medium tabular-nums">
                                                                {project.progress}%
                                                            </p>

                                                            <div className="h-1.5 overflow-hidden rounded-full bg-muted">

                                                                <div
                                                                    className="h-full rounded-full bg-green-600"
                                                                    style={{
                                                                        width: `${Math.max(
                                                                            0,
                                                                            Math.min(
                                                                                100,
                                                                                project.progress,
                                                                            ),
                                                                        )}%`,
                                                                    }}
                                                                />

                                                            </div>

                                                        </td>

                                                        <td className="min-w-[150px] px-4 py-3 text-xs">
                                                            {project.start_date && project.target_date ? <><p>{project.start_date.slice(0,10)}</p><p className="mt-1 text-muted-foreground">to {project.target_date.slice(0,10)}</p></> : <span className="text-amber-600">Not scheduled</span>}
                                                        </td>
                                                        <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                                                            <ProjectActions onView={() => openView(project)} onEdit={() => openEdit(project)} />
                                                        </td>
                                                    </tr>
                                                ),
                                            )
                                        )}

                                    </tbody>
                                </table>

                            </div>

                            )}

                            {/* TABLE FOOTER */}

                            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
                                Showing {filteredProjects.length}
                                {' '}of {projects.length} projects
                            </div>

                        </section>
                    </>
                )}

            </PageContainer>
        </>
    );
}

function StatusBadge({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    return (
        <span
            className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${
                statusStyles[status] ??
                'bg-muted text-muted-foreground'
            }`}
        >
            {label}
        </span>
    );
}

function InfoCard({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-lg border bg-muted/30 p-3">

            <p className="text-xs font-medium capitalize text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 break-words text-sm font-medium">
                {value}
            </p>

        </div>
    );
}

function ProjectActions({onView,onEdit}: {onView:()=>void;onEdit:()=>void}) {
    const menu = useRef<HTMLDetailsElement>(null);
    useEffect(() => {
        const close = (event: PointerEvent) => { if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false; };
        const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); } };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
    }, []);
    const run = (action:()=>void) => { if(menu.current) menu.current.open=false; action(); };
    const item = 'flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs hover:bg-muted';
    return <details ref={menu} className="relative" onToggle={e => { const el=e.currentTarget; if(el.open) { const r=el.getBoundingClientRect(); const panel=el.querySelector<HTMLElement>('[data-panel]'); if(panel) { panel.style.top=`${Math.min(r.bottom+4, window.innerHeight-180)}px`; panel.style.right=`${Math.max(8,window.innerWidth-r.right)}px`; } } }}>
        <summary aria-label="Project actions" className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded hover:bg-muted [&::-webkit-details-marker]:hidden"><MoreVertical size={17}/></summary>
        <div data-panel className="fixed z-50 w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
            <button type="button" className={item} onClick={()=>run(onView)}><Eye size={14}/>Open Project</button>
            <button type="button" className={item} onClick={()=>run(onEdit)}><Pencil size={14}/>Edit Project</button>
            <button type="button" className={item} onClick={()=>run(onEdit)}><CalendarDays size={14}/>Edit Schedule</button>
            <button type="button" className={item} onClick={()=>run(onView)}><History size={14}/>View Lifecycle</button>
        </div>
    </details>;
}

function DocumentationStatus({ ready }: { ready?: boolean }) {
    return <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium ${ready ? 'border-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'border-amber-500/20 text-amber-600 dark:text-amber-400'}`}>
        {ready ? <CheckCircle2 size={13}/> : <Clock size={13}/>}
        {ready === undefined ? 'Unknown' : ready ? 'Available' : 'Pending'}
    </span>;
}


function cleanHoldReason(reason: string | null): string | null {
    return reason?.replace(/^\[WAREHOUSE_MATERIALS\]\s*/, '') || null;
}

function ProjectHoldNotice({ project, statuses }: { project: Project; statuses: Record<string, string> }) {
    const warehouse = project.hold_reason?.startsWith('[WAREHOUSE_MATERIALS]') ?? false;
    const date = project.held_at ? new Date(project.held_at) : null;
    const heldAt = date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }) : 'Not recorded';
    return (
        <section role="status" className="space-y-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-5">
            <div className="flex items-start gap-3">
                <AlertTriangle size={22} className="shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="flex-1">
                    <h2 className="text-sm font-semibold text-amber-700 dark:text-amber-300">{warehouse ? 'Awaiting Material Fulfillment' : 'Project On Hold'}</h2>
                    <p className="mt-1 text-sm">{cleanHoldReason(project.hold_reason) ?? 'No hold reason recorded.'}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => router.reload({ only: ['projects'] })}><RefreshCw size={14}/> Refresh</Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                <InfoCard label="On Hold Since" value={heldAt}/>
                <InfoCard label="Previous Status" value={project.status_before_hold ? statuses[project.status_before_hold] ?? project.status_before_hold : 'Not recorded'}/>
                <InfoCard label="Responsible Department" value={warehouse ? 'Warehouse' : 'Not specified'}/>
            </div>
            {warehouse && <div className="flex justify-end"><Button variant="outline" asChild><Link href={`/planner/projects/${project.id}/requisitions`}><ClipboardList size={16}/> View Material Requisitions</Link></Button></div>}
        </section>
    );
}
