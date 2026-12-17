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

import DesignDocumentManager, {type Document as ManagedDocument} from '@/components/projects/design-document-manager';
import { MaterialRequisitionForm } from '@/pages/planner/material-requisitions/create';
import { DeploymentWorkspace } from '@/pages/planner/deployments/index';
import type { ComponentProps } from 'react';
import ProjectLifecycle from '@/components/projects/project-lifecycle';

type ToolboxCompliance = { schedule_configured: boolean; due_briefings: number; submitted: number; overdue: number; due_today: number };

const normalizeStage = (stage: string) => ({ deployment_preparation: "deployment", attendance: "toolbox_talk", daily_operations: "service_report", completed: "project_closeout" } as Record<string, string>)[stage] ?? stage;
const workspaceStages = ["registration", "design_documentation", "material_requisition", "deployment", "toolbox_talk", "service_report", "site_acceptance", "project_closeout"];

type DesignFile = { id: number; title: string; original_name: string; revision: number; review_status: string; review_remarks?: string | null; reviewed_at?: string | null };
type DesignChecklist = { type: string; label: string; required: boolean; status: string; documents: ManagedDocument[] };
type DesignSummary = { required_count: number; available_count: number; verified_count: number; completion_percentage: number; all_verified: boolean; checklist: DesignChecklist[] };

type RequisitionRecord = { id: number; requisition_code: string; status: string; required_date: string | null; remarks: string | null; warehouse_remarks?: string | null; items: { id: number; project_bom_item_id: number; material_code: string | null; description: string; unit: string; requested_quantity: string; available_quantity: string | null; allocated_quantity: string; availability_status: string; remarks?: string | null; allocations?: { released_quantity: string }[] }[] };
type RequisitionWorkspaceData = { can_create: boolean; materials: ComponentProps<typeof MaterialRequisitionForm>['materials']; requisitions: RequisitionRecord[] };
type DeploymentWorkspaceData = Omit<ComponentProps<typeof DeploymentWorkspace>, 'project' | 'embedded' | 'errors'>;
type Project = {
    requisition_workspace?: RequisitionWorkspaceData;
    deployment_workspace?: DeploymentWorkspaceData;
    design_documentation?: DesignSummary;
    design_handover_accepted?: boolean;
    can_accept_design_handover?: boolean;
    toolbox_compliance?: ToolboxCompliance | null;
    toolbox_deployment_id?: number | null;
    id: number;
    status: string;
    current_stage: string;
    hold_reason: string | null;
    held_at: string | null;
    status_before_hold?: string | null;
    progress: number;
    documents_count: number;
    completed_stages?: string[];
    stage_completion?: Record<string, boolean>;
    stage_personnel?: Record<string, string[]>;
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

    const { url, props: { errors: pageErrors } } = usePage();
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

    const [detailsTab, setDetailsTab] = useState<'workspace' | 'information'>('workspace');
    const [notice, setNotice] = useState('');
    const [viewOverride, setViewOverride] = useState<{ projectId: number; stage: string } | null>(null);
    const rawStage = selected && viewOverride?.projectId === selected.id
        ? viewOverride.stage : selected?.current_stage;
    const selectedStage = rawStage ? normalizeStage(rawStage) : undefined;
    const viewIndex = workspaceStages.findIndex(s => s === selectedStage);
    const completedStages = selected?.completed_stages ?? [];
    const phaseNames: Record<string, string> = { registration: "Initiation", design_documentation: "Planning", material_requisition: "Planning", deployment_preparation: "Deployment", deployment: "Deployment", attendance: "Execution", toolbox_talk: "Execution", service_report: "Execution", daily_operations: "Execution", site_acceptance: "Turnover", project_closeout: "Closure", completed: "Closure" };
    function selectStage(value: string) {
        setDetailsTab('workspace');
        if (selected) setViewOverride({ projectId: selected.id, stage: normalizeStage(value) });
    }
    const nextStage = viewIndex >= 0 ? workspaceStages[viewIndex + 1] : undefined;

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

        return matchesSearch && matchesStatus && (classification === 'all' || project.classification?.toLowerCase() === classification) && (stage === 'all' || normalizeStage(project.current_stage) === stage);
    });

    function stageLabel(stage: string) {
        stage = normalizeStage(stage);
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
        if (project) {
            setSelectedId(project.id);
            setMode('view');
            const workspace = query.get('workspace');
            if (workspace && workspaceStages.includes(normalizeStage(workspace))) {
                setViewOverride({ projectId: project.id, stage: normalizeStage(workspace) });
                setDetailsTab('workspace');
            }
        }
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
        setViewOverride(null);
        setDetailsTab('workspace');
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
                    <div className="min-w-0 space-y-5">

                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={backToList}
                        >
                            <ArrowLeft size={16} />
                            Back to Projects
                        </Button>

                        {/* PROJECT HEADER */}

                        <section className="min-w-0 rounded-lg border bg-card p-3 sm:p-5 text-card-foreground">

                            <div className="flex flex-wrap items-start justify-between gap-4">

                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {selected.project_code}
                                    </p>

                                    <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight text-foreground">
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

                                <div className="flex flex-wrap items-center gap-2">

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
                                        'repeat(auto-fit, minmax(min(160px, 100%), 1fr))',
                                }}
                            >
                                <InfoCard
                                    label="Current Phase"
                                    value={phaseNames[selected.current_stage] ?? stageLabel(selected.current_stage)}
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
                            key={selected.id}
                            currentStage={
                                selected.current_stage
                            }
                            status={selected.status}
                            selectedStage={selectedStage}
                            completedStages={completedStages}
                            stageCompletion={selected.stage_completion}
                            stagePersonnel={selected.stage_personnel}
                            toolboxCompliance={selected.toolbox_compliance}
                            onStageSelect={selectStage}
                            holdReason={
                                selected.hold_reason
                            }
                        />

                        <div className="flex flex-wrap gap-5 border-b px-1" role="group" aria-label="Project details">
                            {(['workspace', 'information'] as const).map(tab => <button key={tab} type="button" aria-pressed={detailsTab === tab} onClick={() => setDetailsTab(tab)} className={`border-b-2 px-1 py-3 text-sm font-medium ${detailsTab === tab ? 'border-[#11166B] text-[#11166B]' : 'border-transparent text-muted-foreground'}`}>{tab === 'workspace' ? 'Workspace' : 'Project Information'}</button>)}
                        </div>
                        {detailsTab === 'workspace' && selectedStage !== 'registration' && <>
                        {(selectedStage === 'design_documentation') && (
<DesignDocumentation key={selected.id} project={selected} />
                        )}
                        {selectedStage === 'material_requisition' && <EmbeddedRequisitions key={selected.id} project={selected} />}
                        {selectedStage === 'deployment' && (selected.deployment_workspace ? <DeploymentWorkspace key={selected.id} project={{id:selected.id, project_code:selected.project_code ?? '', project_name:selected.project_name ?? '', status:selected.status, current_stage:selected.current_stage, hold_reason:selected.hold_reason}} {...selected.deployment_workspace} embedded errors={pageErrors} /> : <p className="text-sm text-muted-foreground">Deployment workspace unavailable.</p>)}
                        {selectedStage === 'toolbox_talk' && (
                            <section className="min-w-0 rounded-lg border bg-card p-3 sm:p-5">
                                <h2 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={17}/> Toolbox Talk</h2>
                                <p className="mt-1 text-xs text-muted-foreground">Scheduled safety briefings and attendance · Planner / Foreman</p>
                                {selected.toolbox_compliance?.schedule_configured ? (
                                    <div className="mt-4 space-y-3">
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            <InfoCard label="Due briefings" value={String(selected.toolbox_compliance.due_briefings)}/>
                                            <InfoCard label="Submitted" value={String(selected.toolbox_compliance.submitted)}/>
                                            <InfoCard label="Overdue" value={String(selected.toolbox_compliance.overdue)}/>
                                            <InfoCard label="Due today" value={String(selected.toolbox_compliance.due_today)}/>
                                        </div>
                                        {selected.toolbox_compliance.overdue > 0 && <p className="text-sm font-medium text-red-600">{selected.toolbox_compliance.overdue} overdue briefing(s) require attention.</p>}
                                    </div>
                                ) : <p className="mt-4 text-sm text-muted-foreground">{selected.toolbox_compliance ? 'Confirmed working schedule required.' : 'Project compliance data is not connected yet.'}</p>}
                                <div className="mt-4 flex flex-wrap justify-end"><Button asChild><Link href={selected.toolbox_deployment_id ? `/planner/toolbox-talk?deployment=${selected.toolbox_deployment_id}` : '/planner/toolbox-talk'}><ClipboardList size={16}/>{selected.toolbox_deployment_id ? 'Open Scheduled Toolbox Talks' : 'Open Toolbox Talk Directory'}</Link></Button></div>
                            </section>
                        )}
                        {selectedStage && !['registration', 'design_documentation', 'material_requisition', 'deployment', 'toolbox_talk'].includes(selectedStage) && (
                            <section className="min-w-0 rounded-lg border bg-card p-3 sm:p-5">
                                <h2 className="text-sm font-semibold">{stageLabel(selectedStage)}</h2>
                                <p className="mt-2 text-sm text-muted-foreground">{selectedStage === 'completed' ? 'Final completion requires verified closeout.' : 'Project-specific records and completion verification are not connected for this stage yet.'}</p>
                                {['service_report', 'site_acceptance'].includes(selectedStage) && <div className="mt-4 flex flex-wrap justify-end"><Button asChild><Link href={selectedStage === 'service_report' ? '/planner/service-reports' : '/planner/site-acceptance'}>Open {stageLabel(selectedStage)} directory</Link></Button></div>}
                            </section>
                        )}

                        </>}
                        {/* PROJECT INFORMATION */}
                        {(detailsTab === 'information' || selectedStage === 'registration') && (

                        <section className="min-w-0 rounded-lg border bg-card p-3 sm:p-5 text-card-foreground">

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
                                        'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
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
                        )}
                        <section className="min-w-0 rounded-lg border bg-card p-3 sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="text-xs text-muted-foreground">Selected requirement</p>
                                    <p className="text-sm font-semibold">{stageLabel(selectedStage ?? selected.current_stage)}</p>
                                    <p className="mt-1 text-xs text-muted-foreground">{nextStage ? `Next: ${stageLabel(nextStage)}` : 'Final completion requires project closeout.'}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button variant="outline" type="button" disabled={viewIndex <= 0} onClick={() => selectStage(workspaceStages[viewIndex - 1])}><ArrowLeft size={16}/> Previous</Button>
                                    <Button type="button" disabled={!nextStage} onClick={() => { if (nextStage) selectStage(nextStage); }}>Next <ArrowRight size={16}/></Button>
                                </div>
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
                                    <option value="all">All Stages</option>{workspaceStages.map(s => <option key={s} value={s}>{stageLabel(s)}</option>)}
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

function DesignDocumentation({ project }: { project: Project }) {
    const summary = project.design_documentation;
    const [review, setReview] = useState<{ file: DesignFile; status: 'verified' | 'returned' } | null>(null);
    const form = useForm({ review_status: 'verified', review_remarks: '' });
    const handover = useForm({});
    const base = `/planner/projects/${project.id}`;
    const locked = project.status === 'completed';
    function openReview(file: DesignFile, status: 'verified' | 'returned') {
        form.clearErrors();
        form.setData({ review_status: status, review_remarks: '' });
        setReview({ file, status });
    }
    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!review || form.processing || (review.status === 'returned' && !form.data.review_remarks.trim())) return;
        form.post(`${base}/documents/${review.file.id}/review`, { preserveScroll: true, onSuccess: () => setReview(null) });
    }
    return <section className="min-w-0 space-y-4 rounded-lg border bg-card p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Design Documentation</h2><p className="mt-1 text-xs text-muted-foreground">Review Survey &amp; Design deliverables for this project.</p></div><Button variant="outline" size="sm" onClick={() => router.reload({ only: ['projects'] })}><RefreshCw size={14}/> Refresh</Button></div>
        {!summary ? <p className="text-sm text-muted-foreground">Document checklist unavailable. Verify the Planner controller.</p> : <>
            <div className="grid grid-cols-2 gap-3"><InfoCard label="Available" value={`${summary.available_count}/${summary.required_count}`}/><InfoCard label="Verified" value={`${summary.verified_count}/${summary.required_count}`}/></div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-[#11166B]" style={{ width: `${summary.completion_percentage}%` }}/></div>
            <DesignDocumentManager projectId={project.id} documents={summary.checklist.flatMap(item=>item.documents)} role="planner" locked={locked} onReview={(file,status)=>openReview({...file,review_status:file.review_status ?? "pending"},status)}/>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"><div><p className="text-sm font-medium">{project.design_handover_accepted ? 'Handover accepted' : 'Design Handover'}</p><p className="text-xs text-muted-foreground">All required documents must be verified before acceptance.</p></div><Button disabled={!project.can_accept_design_handover || handover.processing || form.processing} onClick={() => { if (window.confirm('Accept this verified design package?')) handover.post(`${base}/design-handover/accept`, { preserveScroll: true }); }}>Accept Handover</Button></div>
            {Object.entries(handover.errors).map(([key, error]) => <p key={key} role="alert" className="text-xs text-red-600">{String(error)}</p>)}
        </>}
        {review && <form onSubmit={submit} className="space-y-3 rounded-md border p-4"><h3 className="text-sm font-semibold">{review.status === 'verified' ? 'Verify document' : 'Return for correction'}</h3><p className="break-all text-xs text-muted-foreground">{review.file.original_name}</p><label className="block text-sm">Review remarks {review.status === 'returned' ? '(Required)' : '(Optional)'}<textarea className="mt-1 w-full rounded-md border bg-background p-2 text-sm" rows={3} maxLength={2000} required={review.status === 'returned'} value={form.data.review_remarks} onChange={e => form.setData('review_remarks', e.target.value)} disabled={form.processing}/></label>{Object.entries(form.errors).map(([key,error]) => <p key={key} role="alert" className="text-xs text-red-600">{String(error)}</p>)}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={form.processing} onClick={() => setReview(null)}>Cancel</Button><Button type="submit" disabled={form.processing || (review.status === 'returned' && !form.data.review_remarks.trim())}>Confirm</Button></div></form>}
    </section>;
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

function EmbeddedRequisitions({project}: {project: Project}) {
    const data = project.requisition_workspace;
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState<number | null>(null);
    const [cancelling, setCancelling] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const edit = useForm({required_date:'', remarks:'', items: [] as {project_bom_item_id:number; requested_quantity:string; remarks:string}[]});
    const cancel = useForm({reason:''});
    const base = `/planner/projects/${project.id}/requisitions`;
    const locked = project.status === 'completed';
    const context = {id:project.id, project_code:project.project_code ?? '', project_name:project.project_name ?? '', status:project.status, current_stage:project.current_stage};
    if (!data) return <p className="text-sm text-muted-foreground">Material requisition workspace unavailable.</p>;
    function action(id:number, kind:'submit'|'delete') {
        if (!window.confirm(kind === 'submit' ? 'Submit this draft to Warehouse?' : 'Delete this draft?')) return;
        setError(''); setBusy(true);
        const options = {preserveScroll:true, onFinish:()=>setBusy(false), onError:(errors:Record<string,string>)=>setError(Object.values(errors).join(' '))};
        if (kind === 'submit') router.post(`${base}/${id}/submit`, {}, options); else router.delete(`${base}/${id}`, options);
    }
    return <section className="min-w-0 space-y-4 rounded-lg border bg-card p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold">Material Requisition</h2><p className="text-xs text-muted-foreground">Prepare requests and monitor Warehouse fulfillment.</p></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={()=>router.reload({only:['projects']})}><RefreshCw size={14}/> Refresh</Button><Button size="sm" disabled={locked || !data.can_create || creating || editing!==null || busy} onClick={()=>setCreating(true)}><Plus size={14}/> New Requisition</Button></div></div>
        {!data.can_create && <p className="rounded-md border p-3 text-sm text-muted-foreground">New requests are unavailable until project eligibility requirements are met.</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {creating && data.can_create && !locked && <MaterialRequisitionForm project={context} materials={data.materials} embedded onCancel={()=>setCreating(false)} onSaved={()=>setCreating(false)}/>}
        {!data.requisitions.length && <p className="rounded-md border border-dashed p-5 text-center text-sm text-muted-foreground">No material requisitions yet.</p>}
        {data.requisitions.map(r=><article key={r.id} className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold text-sm">{r.requisition_code}</h3><p className="text-xs text-muted-foreground">Required: {r.required_date?.slice(0,10) || 'Not specified'}</p></div><StatusBadge status={r.status} label={r.status.replaceAll('_',' ')}/></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="border-b bg-muted/50"><tr>{['Material','Requested','Available','Allocated','Released','Status'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody className="divide-y">{r.items.map(i=><tr key={i.id}><td className="p-2"><p className="font-medium">{i.description}</p><p className="text-muted-foreground">{i.material_code || 'No code'} · {i.unit}</p></td><td className="p-2">{i.requested_quantity}</td><td className="p-2">{i.available_quantity ?? '—'}</td><td className="p-2">{i.allocated_quantity}</td><td className="p-2">{(i.allocations ?? []).reduce((sum,a)=>sum+Number(a.released_quantity),0).toFixed(4).replace(/\.?0+$/,'') || '0'}</td><td className="p-2">{i.availability_status.replaceAll('_',' ')}</td></tr>)}</tbody></table></div>
            {r.remarks && <p className="text-xs whitespace-pre-wrap">Remarks: {r.remarks}</p>}{r.warehouse_remarks && <p className="text-xs whitespace-pre-wrap">Warehouse: {r.warehouse_remarks}</p>}
            {!locked && r.status==='draft' && <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" size="sm" disabled={!data.can_create || busy || creating || editing!==null} onClick={()=>{edit.clearErrors();edit.setData({required_date:r.required_date?.slice(0,10) ?? '',remarks:r.remarks ?? '',items:r.items.map(i=>({project_bom_item_id:i.project_bom_item_id,requested_quantity:String(i.requested_quantity),remarks:i.remarks ?? ''}))});setEditing(r.id);}}>Edit Draft</Button><Button variant="outline" size="sm" disabled={busy || editing!==null} onClick={()=>action(r.id,'delete')}>Delete Draft</Button><Button size="sm" disabled={!data.can_create || busy || editing!==null} onClick={()=>action(r.id,'submit')}>Submit to Warehouse</Button></div>}
            {!locked && ['draft','submitted'].includes(r.status) && <Button variant="outline" size="sm" disabled={busy || editing!==null} onClick={()=>{cancel.reset();cancel.clearErrors();setCancelling(r.id);}}>Cancel Requisition</Button>}
            {editing===r.id && <form className="space-y-3 border-t pt-3" onSubmit={e=>{e.preventDefault();edit.put(`${base}/${r.id}`,{preserveScroll:true,onSuccess:()=>setEditing(null)});}}><label className="block text-sm">Required date<Input type="date" value={edit.data.required_date} onChange={e=>edit.setData('required_date',e.target.value)}/></label>{edit.data.items.map((i,index)=><div key={i.project_bom_item_id} className="flex flex-wrap items-center gap-2"><span className="flex-1 text-xs">{data.materials.find(m=>m.id===i.project_bom_item_id)?.description ?? r.items.find(m=>m.project_bom_item_id===i.project_bom_item_id)?.description}</span><Input className="w-28" type="number" min="0.0001" step="0.0001" value={i.requested_quantity} onChange={e=>edit.setData('items',edit.data.items.map((x,j)=>j===index?{...x,requested_quantity:e.target.value}:x))}/><Button type="button" variant="outline" size="sm" onClick={()=>edit.setData('items',edit.data.items.filter((_,j)=>j!==index))}>Remove</Button></div>)}<select className="w-full rounded border bg-background p-2 text-sm" value="" onChange={e=>{const m=data.materials.find(m=>m.id===Number(e.target.value));if(m)edit.setData('items',[...edit.data.items,{project_bom_item_id:m.id,requested_quantity:m.remaining_quantity,remarks:''}]);}}><option value="">Add BOM material</option>{data.materials.filter(m=>m.can_request&&!edit.data.items.some(i=>i.project_bom_item_id===m.id)).map(m=><option key={m.id} value={m.id}>{m.description}</option>)}</select><textarea className="w-full rounded border bg-background p-2 text-sm" value={edit.data.remarks} onChange={e=>edit.setData('remarks',e.target.value)}/>{Object.entries(edit.errors).map(([k,v])=><p key={k} className="text-xs text-red-600">{String(v)}</p>)}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={edit.processing} onClick={()=>setEditing(null)}>Cancel</Button><Button type="submit" disabled={edit.processing || !edit.data.items.length}>Save Draft</Button></div></form>}
            {cancelling===r.id && <form className="space-y-2" onSubmit={e=>{e.preventDefault();cancel.post(`${base}/${r.id}/cancel`,{preserveScroll:true,onSuccess:()=>setCancelling(null)});}}><label className="block text-sm">Cancellation reason<textarea required className="w-full rounded border bg-background p-2" value={cancel.data.reason} onChange={e=>cancel.setData('reason',e.target.value)}/></label>{Object.entries(cancel.errors).map(([k,v])=><p key={k} className="text-xs text-red-600">{String(v)}</p>)}<Button type="button" variant="outline" onClick={()=>setCancelling(null)}>Back</Button> <Button type="submit" disabled={cancel.processing || !cancel.data.reason.trim()}>Confirm Cancellation</Button></form>}
        </article>)}
    </section>;
}
