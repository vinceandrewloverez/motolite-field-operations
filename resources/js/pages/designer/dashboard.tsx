import { Head, Link, usePage } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    FolderKanban,
    FileSpreadsheet,
    DraftingCompass,
    ChevronRight,
    ArrowUpRight,
    FileText,
    Activity,
} from 'lucide-react';

import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { SectionCard } from '@/components/shared/section-card';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    client?: string;
    client_name?: string;
    status: string;
    bom_uploaded: boolean;
    plans_uploaded: boolean;
};

type RecentDocument = {
    id: number;
    project_id: number;
    project_name: string;
    document_type: string;
    original_name: string;
    revision?: number;
    created_at: string;
};

type DashboardProps = {
    auth: {
        user: {
            id: number;
            name: string;
            role: string;
        };
    };
    stats?: { totalProjects: number; uploadedBoms: number; uploadedPlans: number; pendingBoms: number; pendingPlans: number; completedDesigns: number; completionRate: number };
    projects?: Project[];
    recentDocuments?: RecentDocument[];
};

export default function DesignerDashboard() {
    const {
        auth,
        stats,
        projects = [],
        recentDocuments = [],
    } = usePage<DashboardProps>().props;

    // DOCUMENTATION STATISTICS

    const totalProjects = stats?.totalProjects ?? projects.length;

    const uploadedBoms = stats?.uploadedBoms ?? projects.filter(
        (project) => project.bom_uploaded
    ).length;

    const uploadedPlans = stats?.uploadedPlans ?? projects.filter(
        (project) => project.plans_uploaded
    ).length;

    const pendingBoms = stats?.pendingBoms ?? totalProjects - uploadedBoms;
    const pendingPlans = stats?.pendingPlans ?? totalProjects - uploadedPlans;

    const completedProjects = stats?.completedDesigns ?? projects.filter(
        (project) =>
            project.bom_uploaded &&
            project.plans_uploaded
    ).length;

    const pendingProjects = projects.filter(
        (project) =>
            !project.bom_uploaded ||
            !project.plans_uploaded
    );

    const percentage = (value: number) =>
        totalProjects > 0
            ? Math.round((value / totalProjects) * 100)
            : 0;

    const completionRate = stats?.completionRate ?? percentage(completedProjects);

    const circumference = 2 * Math.PI * 72;

    const kpis = [
        {
            title: 'Registered Projects',
            value: totalProjects,
            description: 'All registered projects',
            icon: FolderKanban,
            href: '/designer/projects',
            color: 'text-muted-foreground',
        },
        {
            title: 'Pending BOM',
            value: pendingBoms,
            description: 'Awaiting material documentation',
            icon: FileSpreadsheet,
            href: '/designer/projects?filter=bom',
            color: 'text-amber-600',
        },
        {
            title: 'Pending Drawings',
            value: pendingPlans,
            description: 'Awaiting technical documents',
            icon: DraftingCompass,
            href: '/designer/projects?filter=plans',
            color: 'text-amber-600',
        },
        {
            title: 'Documentation Complete',
            value: completedProjects,
            description: 'BOM and drawings available',
            icon: CheckCircle2,
            href: '/designer/projects?filter=complete',
            color: 'text-emerald-600',
        },
    ];

    return (
        <>
            <Head title="Designer Dashboard" />

            <PageContainer>
                <PageHeader eyebrow="Survey & Design" title="Design Overview"
                    description={`Welcome back, ${auth.user.name}. Monitor your project documentation.`}
                    actions={<Badge variant="outline"><Activity className="size-3" /> Designer Workspace</Badge>}
                />
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {kpis.map((item) => (
                        <Link key={item.title} href={item.href} className="group rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
                            <StatCard title={item.title} value={item.value} description={item.description} icon={item.icon} className="h-full transition-colors group-hover:bg-accent/40" />
                        </Link>
                    ))}
                </section>

                {/* ANALYTICS */}

                <section className="grid gap-4 lg:grid-cols-2">

                    {/* COMPLETION DONUT */}

                    <SectionCard title="Documentation Completion" description="Overall project documentation readiness">
                        <div className="flex flex-col items-center justify-center py-6">
                            <div className="relative h-48 w-48">
                                <svg
                                    viewBox="0 0 180 180"
                                    className="h-full w-full"
                                    aria-label={`${completionRate}% documentation complete`}
                                    role="img"
                                >
                                    <circle
                                        cx="90"
                                        cy="90"
                                        r="72"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="15"
                                        className="text-muted"
                                    />

                                    <circle
                                        cx="90"
                                        cy="90"
                                        r="72"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="15"
                                        strokeLinecap="round"
                                        opacity={completionRate === 0 ? 0 : 1}
                                        strokeDasharray={circumference}
                                        strokeDashoffset={
                                            circumference -
                                            (completionRate / 100) *
                                                circumference
                                        }
                                        transform="rotate(-90 90 90)"
                                        className={
                                            completionRate === 100
                                                ? 'text-emerald-600'
                                                : 'text-red-700 dark:text-red-500'
                                        }
                                    />
                                </svg>

                                <div className="absolute inset-0 flex flex-col items-center justify-center">
                                    <span className="text-4xl font-semibold tracking-tight tabular-nums">
                                        {completionRate}%
                                    </span>

                                    <span className="mt-1 text-xs text-muted-foreground">
                                        Complete
                                    </span>
                                </div>
                            </div>

                            <p className="mt-4 text-sm font-medium">
                                {completedProjects} of {totalProjects} projects
                            </p>

                            <p className="mt-1 text-xs text-muted-foreground">
                                With complete design documentation
                            </p>
                        </div>

                        <div className="grid grid-cols-2 divide-x border-t pt-4">
                            <div className="text-center">
                                <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                                    {completedProjects}
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Complete
                                </p>
                            </div>

                            <div className="text-center">
                                <p className="text-xl font-semibold text-amber-600 dark:text-amber-400">
                                    {pendingProjects.length}
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Incomplete
                                </p>
                            </div>
                        </div>
                    </SectionCard>

                    {/* DOCUMENT BREAKDOWN */}

                    <SectionCard title="Documentation Breakdown" description="Upload progress by document type">
                        <div className="space-y-7">

                            <DocumentProgress
                                title="Bill of Materials"
                                icon={FileSpreadsheet}
                                uploaded={uploadedBoms}
                                total={totalProjects}
                                percentage={percentage(uploadedBoms)}
                            />

                            <DocumentProgress
                                title="Plans & Drawings"
                                icon={DraftingCompass}
                                uploaded={uploadedPlans}
                                total={totalProjects}
                                percentage={percentage(uploadedPlans)}
                            />

                        </div>

                        <div className="mt-7 flex flex-wrap gap-5 border-t pt-4">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                                Uploaded
                            </div>

                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/20" />
                                Pending
                            </div>
                        </div>
                    </SectionCard>
                </section>

                {/* WORKLOAD AND RECENT ACTIVITY */}

                <section className="grid items-start gap-4 lg:grid-cols-2">

                    {/* ACTION REQUIRED */}

                    <SectionCard title="Action Required" description="Projects awaiting documentation" noPadding actions={<Badge variant="secondary">{pendingProjects.length} pending</Badge>}>
                        {totalProjects === 0 ? (
                            <EmptyState icon={FolderKanban} title="No registered projects" description="Projects will appear here once registered." />
                        ) : pendingProjects.length === 0 ? (
                            <EmptyState icon={CheckCircle2} title="You're all caught up" description="No pending BOM or drawing uploads." />
                        ) : (
                            <div className="divide-y">
                                {pendingProjects
                                    .slice(0, 5)
                                    .map((project) => (
                                        <Link
                                            key={project.id}
                                            href={`/designer/projects/${project.id}`}
                                            className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50"
                                        >
                                            <div className="rounded-md bg-amber-500/10 p-2">
                                                <Clock
                                                    size={17}
                                                    className="text-amber-600 dark:text-amber-400"
                                                />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="text-[11px] text-muted-foreground">
                                                    {project.project_code}
                                                </p>

                                                <p className="mt-0.5 text-sm font-medium">
                                                    {project.project_name}
                                                </p>

                                                <div className="mt-2 flex flex-wrap gap-2">
                                                    {!project.bom_uploaded && (
                                                        <StatusBadge status="pending" label="BOM Pending" />
                                                    )}

                                                    {!project.plans_uploaded && (
                                                        <StatusBadge status="pending" label="Drawings Pending" />
                                                    )}
                                                </div>
                                            </div>

                                            <ChevronRight
                                                size={16}
                                                className="shrink-0 text-muted-foreground"
                                            />
                                        </Link>
                                    ))}
                            </div>
                        )}

                        <div className="border-t p-3">
                            <Link
                                href="/designer/projects?filter=pending"
                                className="flex items-center justify-center gap-1 text-xs font-medium text-red-700 hover:underline dark:text-red-400"
                            >
                                View pending projects
                                <ArrowUpRight size={13} />
                            </Link>
                        </div>
                    </SectionCard>

                    {/* RECENT DOCUMENTATION */}

                    <SectionCard title="Recent Documentation" description="Latest uploaded files and revisions" noPadding>
                        {recentDocuments.length === 0 ? (
                            <EmptyState icon={FileText} title="No recent activity to display" description="Recent document records will appear here." />
                        ) : (
                            <div className="divide-y">
                                {recentDocuments
                                    .slice(0, 5)
                                    .map((document) => {
                                        const isBom =
                                            document.document_type === 'bom';

                                        const Icon = isBom
                                            ? FileSpreadsheet
                                            : FileText;

                                        return (
                                            <Link
                                                key={document.id}
                                                href={`/designer/projects/${document.project_id}`}
                                                className="flex items-start gap-3 p-4 transition-colors hover:bg-muted/50"
                                            >
                                                <div className="rounded-md bg-muted p-2">
                                                    <Icon
                                                        size={18}
                                                        className="text-muted-foreground"
                                                    />
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium">
                                                        {isBom
                                                            ? 'Bill of Materials'
                                                            : 'Plans & Drawings'}
                                                        {(document.revision ?? 1) > 1
                                                            ? ' revised'
                                                            : ' uploaded'}
                                                    </p>

                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        {document.project_name}
                                                    </p>

                                                    <p className="mt-1 truncate text-xs text-muted-foreground">
                                                        {document.original_name}
                                                    </p>

                                                    <p className="mt-2 text-[11px] text-muted-foreground">
                                                        Revision {document.revision ?? 1}
                                                        {' · '}
                                                        {document.created_at?.slice(0, 10)}
                                                    </p>
                                                </div>

                                                <ChevronRight
                                                    size={15}
                                                    className="mt-1 shrink-0 text-muted-foreground"
                                                />
                                            </Link>
                                        );
                                    })}
                            </div>
                        )}
                    </SectionCard>
                </section>

                {/* FOOTER */}

                <footer className="border-t pt-4 text-xs text-muted-foreground">
                    &copy; {new Date().getFullYear()} Motolite Energy Solutions
                    {' · '}
                    Designer Workspace
                </footer>
            </PageContainer>
        </>
    );
}

// DOCUMENT PROGRESS COMPONENT

function DocumentProgress({
    title,
    icon: Icon,
    uploaded,
    total,
    percentage,
}: {
    title: string;
    icon: typeof FileSpreadsheet;
    uploaded: number;
    total: number;
    percentage: number;
}) {
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <div className="rounded-md bg-muted p-2.5">
                    <Icon
                        size={20}
                        className="text-muted-foreground"
                    />
                </div>

                <div className="flex-1">
                    <p className="text-sm font-medium">
                        {title}
                    </p>

                    <p className="mt-1 text-xs text-muted-foreground">
                        {uploaded} of {total} projects uploaded
                    </p>
                </div>

                <span className="text-xl font-semibold tabular-nums">
                    {percentage}%
                </span>
            </div>

            <div
                className="h-3 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={title}
                aria-valuenow={percentage}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                    style={{
                        width: `${percentage}%`,
                    }}
                />
            </div>

            <div className="flex justify-between text-xs text-muted-foreground">
                <span>{uploaded} uploaded</span>
                <span>{total - uploaded} pending</span>
            </div>
        </div>
    );
}