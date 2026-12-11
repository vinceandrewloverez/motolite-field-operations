import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { SectionCard } from '@/components/shared/section-card';
import { TableToolbar } from '@/components/shared/table-toolbar';
import { DataTable, type DataTableColumn } from '@/components/shared/data-table';
import { StatusBadge, type StatusTone } from '@/components/shared/status-badge';

type ProjectDocument = {
    id: number;
    document_type: string;
    title: string | null;
    original_name: string;
    is_active: boolean;
    archived_at?: string | null;
    superseded_at?: string | null;
    bom_items_count?: number;
    bom_items?: { id: number }[];
};

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    client_name: string;
    client_branch: string | null;
    classification: string;
    city: string | null;
    province: string | null;
    cluster: string | null;
    status: string;
    current_stage: string;
    progress: number;
    documents: ProjectDocument[];
};

type PageProps = {
    projects: Project[];
    options: {
        statuses: Record<string, string>;
        system_types: Record<string, string>;
        stages: { value: string; label: string; roles: string[] }[];
    };
};

function isActive(document: ProjectDocument) {
    return document.is_active !== false && !document.archived_at && !document.superseded_at;
}

function hasBom(project: Project) {
    return (project.documents ?? []).some(document => {
        if (document.document_type !== 'bom' || !isActive(document)) return false;
        const count = document.bom_items_count ?? document.bom_items?.length;
        return count !== undefined && count > 0;
    });
}

function hasPlans(project: Project) {
    return (project.documents ?? []).some(document => document.document_type === 'plans_drawings' && isActive(document));
}

function formatLabel(value?: string | null) {
    return value ? value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : '—';
}

const statusTones: Record<string, StatusTone> = {
    planned: 'neutral', mobilizing: 'info', ongoing: 'info', on_hold: 'warning', completed: 'success',
};
const filterClass = 'h-9 max-w-full rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50';
const documentationOptions = [
    ['all', 'All Documentation'], ['pending', 'Incomplete Documentation'], ['bom', 'Pending BOM'],
    ['plans', 'Pending Plans & Drawings'], ['complete', 'Documentation Complete'],
];

function DocumentStatus({ uploaded }: { uploaded: boolean }) {
    return <StatusBadge status={uploaded ? 'uploaded' : 'pending'} tone={uploaded ? 'success' : 'warning'} />;
}

export default function DesignerProjects() {
    const { props: { projects = [], options }, url } = usePage<PageProps>();
    const initialFilter = new URLSearchParams(url.split('?')[1] ?? '').get('filter') ?? 'all';
    const [search, setSearch] = useState('');
    const [classification, setClassification] = useState('all');
    const [status, setStatus] = useState('all');
    const [documentation, setDocumentation] = useState(documentationOptions.some(([value]) => value === initialFilter) ? initialFilter : 'all');

    const filteredProjects = projects.filter(project => {
        const query = search.trim().toLowerCase();
        const matchesSearch = [project.project_code, project.project_name, project.client_name, project.client_branch, project.city, project.province, project.cluster].some(value => String(value ?? '').toLowerCase().includes(query));
        const bom = hasBom(project);
        const plans = hasPlans(project);
        return matchesSearch &&
            (classification === 'all' || project.classification?.toLowerCase() === classification) &&
            (status === 'all' || project.status === status) &&
            (documentation === 'all' || (documentation === 'pending' && (!bom || !plans)) || (documentation === 'bom' && !bom) || (documentation === 'plans' && !plans) || (documentation === 'complete' && bom && plans));
    });
    const hasFilters = search !== '' || classification !== 'all' || status !== 'all' || documentation !== 'all';
    function clearFilters() {
        setSearch(''); setClassification('all'); setStatus('all'); setDocumentation('all');
    }
    const projectUrl = (project: Project) => `/designer/projects/${project.id}`;
    const columns: DataTableColumn<Project>[] = [
        { key: 'project', header: 'Project', className: 'min-w-[240px]', cell: project => (
            <div className="space-y-1">
                <p className="font-mono text-[11px] text-muted-foreground">{project.project_code}</p>
                <Link href={projectUrl(project)} className="block text-sm font-medium hover:underline">{project.project_name}</Link>
                <p className="text-xs text-muted-foreground">{formatLabel(project.classification)}</p>
            </div>
        ) },
        { key: 'client', header: 'Client & Site', className: 'min-w-[150px]', cell: project => (
            <div className="space-y-1"><p className="font-medium">{project.client_name || '—'}</p><p className="text-muted-foreground">{[project.city, project.province].filter(Boolean).join(', ') || '—'}</p></div>
        ) },
        { key: 'stage', header: 'Current Stage', className: 'min-w-[140px]', cell: project => options?.stages?.find(item => item.value === project.current_stage)?.label ?? formatLabel(project.current_stage) },
        { key: 'status', header: 'Status', cell: project => <StatusBadge status={project.status ?? ''} label={options?.statuses?.[project.status] ?? formatLabel(project.status)} tone={statusTones[project.status]} /> },
        { key: 'bom', header: 'BOM', cell: project => <DocumentStatus uploaded={hasBom(project)} /> },
        { key: 'plans', header: 'Plans & Drawings', cell: project => <DocumentStatus uploaded={hasPlans(project)} /> },
        { key: 'actions', header: 'Actions', headerClassName: 'text-right', className: 'text-right', cell: project => (
            <Button variant="ghost" size="icon" asChild><Link href={projectUrl(project)} title="Open Project" aria-label={`Open ${project.project_name}`}><ChevronRight /></Link></Button>
        ) },
    ];
    return (
        <>
            <Head title="Projects" />
            <PageContainer>
                <PageHeader eyebrow="Survey & Design" title="Projects" description="Browse registered projects and access design documentation." />
                <SectionCard title="Registered Projects" description="Select a project to manage its design documents." actions={<Badge variant="secondary">{projects.length} {projects.length === 1 ? 'project' : 'projects'}</Badge>} noPadding>
                    <TableToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search project, client, or site..." filters={
                        <>
                            <select aria-label="Classification" value={classification} onChange={event => setClassification(event.target.value)} className={filterClass}>
                                <option value="all">All Classifications</option><option value="internal">Internal</option><option value="external">External</option>
                            </select>
                            <select aria-label="Documentation status" value={documentation} onChange={event => setDocumentation(event.target.value)} className={filterClass}>
                                {documentationOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                            <select aria-label="Project status" value={status} onChange={event => setStatus(event.target.value)} className={filterClass}>
                                <option value="all">All Statuses</option>{Object.entries(options?.statuses ?? {}).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                            {hasFilters && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><X /> Clear</Button>}
                        </>
                    } />
                    <DataTable columns={columns} data={filteredProjects} rowKey={project => project.id} onRowClick={project => router.visit(projectUrl(project))} emptyMessage={projects.length ? 'No matching projects' : 'No registered projects'} emptyDescription={projects.length ? 'Try adjusting your search or filters.' : 'Projects registered by the Project Planner will appear here.'} emptyAction={hasFilters ? <Button type="button" variant="outline" size="sm" onClick={clearFilters}>Clear Filters</Button> : undefined} />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
                        <span>Showing {filteredProjects.length} of {projects.length} projects</span><span>Read-only project information</span>
                    </div>
                </SectionCard>
            </PageContainer>
        </>
    );
}
