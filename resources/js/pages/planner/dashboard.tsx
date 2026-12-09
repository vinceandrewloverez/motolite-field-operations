import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    Activity,
    FolderKanban,
    PauseCircle,
    CheckCircle2,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    ArrowUpRight,
    Clock,
    AlertCircle,
    CalendarClock,
    CalendarOff,
    ClipboardList,
} from 'lucide-react';

import { Button } from '@/components/ui/button';

// ==========================================
// TYPES
// ==========================================

type Project = {
    id: number;
    project_code: string;
    project_name: string;
    client_name: string;
    classification: string;
    status: string;
    status_label: string;
    current_stage: string;
    stage_label: string;
    progress: number;
    hold_reason: string | null;
    start_date: string | null;
    target_date: string | null;
    completed_at: string | null;
    has_schedule: boolean;
    is_overdue: boolean;
    bom_ready: boolean;
    plans_uploaded: boolean;
    material_count: number;
};

type PageProps = {
    projects: Project[];
    upcomingDeadlines: Project[];
    overdueProjects: Project[];
    unscheduledProjects: Project[];
};

type TimelineView = 'week' | 'month' | 'quarter';

// ==========================================
// STATUS COLORS
// ==========================================

const statusColors: Record<string, string> = {
    planned: '#64748b',
    mobilizing: '#8b5cf6',
    ongoing: '#2563eb',
    on_hold: '#d97706',
    completed: '#059669',
};

const statusLabels: Record<string, string> = {
    planned: 'Planned',
    mobilizing: 'Mobilizing',
    ongoing: 'Ongoing',
    on_hold: 'On Hold',
    completed: 'Completed',
};

// ==========================================
// DATE HELPERS
// ==========================================

function startOfDay(date: Date) {
    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );
}

function parseDate(value: string) {
    const [year, month, day] = value
        .slice(0, 10)
        .split('-')
        .map(Number);

    return new Date(year, month - 1, day);
}

function addDays(date: Date, amount: number) {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
}

function differenceInDays(a: Date, b: Date) {
    const first = Date.UTC(
        a.getFullYear(),
        a.getMonth(),
        a.getDate()
    );

    const second = Date.UTC(
        b.getFullYear(),
        b.getMonth(),
        b.getDate()
    );

    return Math.round(
        (first - second) / 86400000
    );
}

function formatDate(value: string | null) {
    if (!value) return '—';

    return parseDate(value).toLocaleDateString(
        'en-PH',
        {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }
    );
}

function getTimelineStart(
    date: Date,
    view: TimelineView
) {
    if (view === 'week') {
        const day = date.getDay();

        return addDays(
            startOfDay(date),
            -(day === 0 ? 6 : day - 1)
        );
    }

    if (view === 'quarter') {
        return new Date(
            date.getFullYear(),
            Math.floor(date.getMonth() / 3) * 3,
            1
        );
    }

    return new Date(
        date.getFullYear(),
        date.getMonth(),
        1
    );
}

function getTimelineEnd(
    start: Date,
    view: TimelineView
) {
    if (view === 'week') {
        return addDays(start, 6);
    }

    return new Date(
        start.getFullYear(),
        start.getMonth() +
            (view === 'quarter' ? 3 : 1),
        0
    );
}

function getStatusLabel(project: Project) {
    return (
        project.status_label ||
        statusLabels[project.status] ||
        project.status ||
        'Unknown'
    );
}

// ==========================================
// PLANNER DASHBOARD
// ==========================================

export default function PlannerDashboard() {
    const {
        projects = [],
        upcomingDeadlines = [],
        overdueProjects = [],
        unscheduledProjects = [],
    } = usePage<PageProps>().props;

    const totalProjects = projects.length;

    const ongoingProjects = projects.filter(
        (project) => project.status === 'ongoing'
    );

    const onHoldProjects = projects.filter(
        (project) => project.status === 'on_hold'
    );

    const completedProjects = projects.filter(
        (project) => project.status === 'completed'
    );

    const kpis = [
        {
            title: 'Registered Projects',
            value: totalProjects,
            description: 'All registered projects',
            icon: FolderKanban,
            color: 'text-muted-foreground',
            href: '/planner/projects',
        },
        {
            title: 'Ongoing Projects',
            value: ongoingProjects.length,
            description: 'Projects under execution',
            icon: Activity,
            color: 'text-blue-600',
            href: '/planner/projects?status=ongoing',
        },
        {
            title: 'On Hold',
            value: onHoldProjects.length,
            description: 'Projects requiring resolution',
            icon: PauseCircle,
            color: 'text-amber-600',
            href: '/planner/projects?status=on_hold',
        },
        {
            title: 'Completed Projects',
            value: completedProjects.length,
            description: 'Successfully completed projects',
            icon: CheckCircle2,
            color: 'text-emerald-600',
            href: '/planner/projects?status=completed',
        },
    ];

    const actionRequired = projects
        .filter(
            (project) =>
                project.status !== 'completed' &&
                (
                    project.status === 'on_hold' ||
                    project.is_overdue ||
                    !project.bom_ready ||
                    project.current_stage ===
                        'material_requisition' ||
                    !project.has_schedule
                )
        )
        .sort((a, b) => {
            const priority = (project: Project) =>
                project.is_overdue
                    ? 0
                    : project.status === 'on_hold'
                      ? 1
                      : 2;

            return priority(a) - priority(b);
        });

    return (
        <>
            <Head title="Planner Dashboard" />

            <main className="min-h-full min-w-0 space-y-6 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Field Operations
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Operations Overview
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Monitor project schedules, resource availability,
                            and deployment readiness.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <Activity size={14} />
                        Planner Workspace
                    </div>
                </header>

                {/* KPI CARDS */}

                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {kpis.map((item) => (
                        <Link
                            key={item.title}
                            href={item.href}
                            className="group rounded-lg border bg-card p-4 transition-colors hover:bg-accent/40"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-muted-foreground">
                                    {item.title}
                                </span>

                                <item.icon
                                    size={18}
                                    className={item.color}
                                />
                            </div>

                            <div className="mt-3 flex items-end justify-between">
                                <p className="text-3xl font-semibold tracking-tight tabular-nums">
                                    {item.value}
                                </p>

                                <ArrowUpRight
                                    size={15}
                                    className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                                />
                            </div>

                            <p className="mt-2 text-xs text-muted-foreground">
                                {item.description}
                            </p>
                        </Link>
                    ))}
                </section>

                <PlanningPreview projects={projects} />

                {/* MASTER GANTT CHART */}

                <ProjectGantt projects={projects} />

                {/* ACTION REQUIRED AND DEADLINES */}

                <section className="grid items-start gap-4 lg:grid-cols-2">

                    {/* ACTION REQUIRED */}

                    <div className="overflow-hidden rounded-lg border bg-card">

                        <div className="flex items-center justify-between gap-3 border-b p-4">
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Action Required
                                </h2>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Projects requiring planner attention
                                </p>
                            </div>

                            <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                                {actionRequired.length} projects
                            </span>
                        </div>

                        {actionRequired.length === 0 ? (
                            <EmptyState
                                icon={CheckCircle2}
                                title="No outstanding actions"
                                description="No project issues identified from the current records."
                            />
                        ) : (
                            <div className="divide-y">
                                {actionRequired
                                    .slice(0, 5)
                                    .map((project) => (
                                        <ProjectAction
                                            key={project.id}
                                            project={project}
                                        />
                                    ))}
                            </div>
                        )}

                        <div className="border-t p-3">
                            <Link
                                href="/planner/projects"
                                className="flex items-center justify-center gap-1 text-xs font-medium text-red-700 hover:underline dark:text-red-400"
                            >
                                View all projects
                                <ArrowUpRight size={13} />
                            </Link>
                        </div>
                    </div>

                    {/* UPCOMING DEADLINES */}

                    <div className="overflow-hidden rounded-lg border bg-card">

                        <div className="border-b p-4">
                            <h2 className="text-sm font-semibold">
                                Upcoming Deadlines
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Scheduled project completion dates
                            </p>
                        </div>

                        {upcomingDeadlines.length === 0 ? (
                            <EmptyState
                                icon={CalendarClock}
                                title="No upcoming deadlines"
                                description="Scheduled completion dates will appear here."
                            />
                        ) : (
                            <div className="divide-y">
                                {upcomingDeadlines.map(
                                    (project) => (
                                        <DeadlineItem
                                            key={project.id}
                                            project={project}
                                        />
                                    )
                                )}
                            </div>
                        )}
                    </div>
                </section>

                {/* OVERDUE AND UNSCHEDULED PROJECTS */}

                <section className="grid items-start gap-4 lg:grid-cols-2">

                    <ProjectIssueList
                        title="Overdue Projects"
                        description="Unfinished projects past their target date"
                        projects={overdueProjects}
                        icon={AlertCircle}
                        emptyTitle="No overdue projects"
                        overdue
                    />

                    <ProjectIssueList
                        title="Unscheduled Projects"
                        description="Projects without a valid start or target date"
                        projects={unscheduledProjects}
                        icon={CalendarOff}
                        emptyTitle="All projects are scheduled"
                    />

                </section>

                {/* FOOTER */}

                <footer className="border-t pt-4 text-xs text-muted-foreground">
                    &copy; {new Date().getFullYear()}
                    {' '}Motolite Energy Solutions
                    {' · '}
                    Planner Workspace
                </footer>
            </main>
        </>
    );
}

// ==========================================
// MASTER GANTT CHART
// ==========================================

function ProjectGantt({
    projects,
}: {
    projects: Project[];
}) {
    const today = startOfDay(new Date());

    const [view, setView] =
        useState<TimelineView>('month');

    const [anchorDate, setAnchorDate] =
        useState(today);

    const [statusFilter, setStatusFilter] =
        useState('all');

    const start = getTimelineStart(
        anchorDate,
        view
    );

    const end = getTimelineEnd(
        start,
        view
    );

    const totalDays =
        differenceInDays(end, start) + 1;

    const days = Array.from(
        { length: totalDays },
        (_, index) => addDays(start, index)
    );

    const dayWidth =
        view === 'week'
            ? 95
            : view === 'month'
              ? 36
              : 24;

    const timelineWidth =
        totalDays * dayWidth;

    const scheduledProjects = projects
        .filter(
            (project) =>
                project.has_schedule &&
                project.start_date &&
                project.target_date &&
                (
                    statusFilter === 'all' ||
                    project.status === statusFilter
                )
        )
        .sort((a, b) =>
            (a.start_date ?? '').localeCompare(
                b.start_date ?? ''
            )
        );

    const visibleProjects =
        scheduledProjects.filter((project) => {
            const projectStart = parseDate(
                project.start_date!
            );

            const projectEnd = parseDate(
                project.target_date!
            );

            return (
                projectStart <= end &&
                projectEnd >= start
            );
        });

    const todayIndex = differenceInDays(
        today,
        start
    );

    const showToday =
        todayIndex >= 0 &&
        todayIndex < totalDays;

    function navigate(direction: number) {
        if (view === 'week') {
            setAnchorDate(
                addDays(start, direction * 7)
            );
        } else {
            setAnchorDate(
                new Date(
                    start.getFullYear(),
                    start.getMonth() +
                        direction *
                            (view === 'quarter' ? 3 : 1),
                    1
                )
            );
        }
    }

    function timelineLabel() {
        if (view === 'month') {
            return start.toLocaleDateString(
                'en-PH',
                {
                    month: 'long',
                    year: 'numeric',
                }
            );
        }

        if (view === 'quarter') {
            return `Q${Math.floor(
                start.getMonth() / 3
            ) + 1} ${start.getFullYear()}`;
        }

        return (
            start.toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
            }) +
            ' – ' +
            end.toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
            })
        );
    }

    return (
        <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

            {/* GANTT HEADER */}

            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                        <CalendarDays
                            size={17}
                            className="text-muted-foreground"
                        />

                        Project Schedule
                    </h2>

                    <p className="mt-1 text-xs text-muted-foreground">
                        Master Gantt chart · All registered projects
                    </p>
                </div>

                <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                    {visibleProjects.length} scheduled
                    {' · '}
                    {projects.length} total
                </span>
            </div>

            {/* TIMELINE CONTROLS */}

            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                <div className="flex flex-wrap items-center gap-2">

                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Previous period"
                        onClick={() => navigate(-1)}
                    >
                        <ChevronLeft size={16} />
                    </Button>

                    <span className="min-w-[130px] text-center text-sm font-medium">
                        {timelineLabel()}
                    </span>

                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Next period"
                        onClick={() => navigate(1)}
                    >
                        <ChevronRight size={16} />
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                            setAnchorDate(today)
                        }
                    >
                        Today
                    </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">

                    <div className="flex rounded-md border p-0.5">
                        {(
                            [
                                'week',
                                'month',
                                'quarter',
                            ] as TimelineView[]
                        ).map((item) => (
                            <button
                                key={item}
                                type="button"
                                aria-pressed={view === item}
                                onClick={() => setView(item)}
                                className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                                    view === item
                                        ? 'bg-red-700 text-white'
                                        : 'text-muted-foreground hover:bg-muted'
                                }`}
                            >
                                {item}
                            </button>
                        ))}
                    </div>

                    <select
                        aria-label="Filter project status"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(
                                event.target.value
                            )
                        }
                        className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                    >
                        <option value="all">
                            All Statuses
                        </option>

                        {Object.entries(
                            statusLabels
                        ).map(([value, label]) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* SCROLLABLE GANTT */}

            <div className="max-h-[540px] overflow-auto">

                <div
                    className="relative"
                    style={{
                        minWidth: 280 + timelineWidth,
                    }}
                >

                    {/* DATE HEADER */}

                    <div className="sticky top-0 z-30 flex border-b bg-muted">

                        <div className="sticky left-0 z-40 flex w-[280px] shrink-0 items-center border-r bg-muted px-4 py-3 text-xs font-medium">
                            Project
                        </div>

                        <div
                            className="flex shrink-0"
                            style={{
                                width: timelineWidth,
                            }}
                        >
                            {days.map((day, index) => {
                                const weekend =
                                    day.getDay() === 0 ||
                                    day.getDay() === 6;

                                const current =
                                    index === todayIndex;

                                return (
                                    <div
                                        key={day.toISOString()}
                                        className={`flex shrink-0 flex-col items-center justify-center border-r py-2 ${
                                            current
                                                ? 'bg-red-700 text-white'
                                                : weekend
                                                  ? 'bg-muted-foreground/10'
                                                  : ''
                                        }`}
                                        style={{
                                            width: dayWidth,
                                        }}
                                    >
                                        <span className="text-[9px] uppercase opacity-70">
                                            {day.toLocaleDateString(
                                                'en-PH',
                                                {
                                                    weekday: 'short',
                                                }
                                            ).slice(0, 2)}
                                        </span>

                                        <span className="text-xs font-medium tabular-nums">
                                            {day.getDate()}
                                        </span>

                                        {(view === 'quarter' &&
                                            day.getDate() === 1) && (
                                            <span className="text-[8px]">
                                                {day.toLocaleDateString(
                                                    'en-PH',
                                                    {
                                                        month: 'short',
                                                    }
                                                )}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* PROJECT ROWS */}

                    {visibleProjects.map((project) => {
                        const projectStart = parseDate(
                            project.start_date!
                        );

                        const projectEnd = parseDate(
                            project.target_date!
                        );

                        const rawStart =
                            differenceInDays(
                                projectStart,
                                start
                            );

                        const rawEnd =
                            differenceInDays(
                                projectEnd,
                                start
                            ) + 1;

                        const visibleStart =
                            Math.max(0, rawStart);

                        const visibleEnd =
                            Math.min(totalDays, rawEnd);

                        const duration =
                            rawEnd - rawStart;

                        const progress = Math.max(
                            0,
                            Math.min(
                                100,
                                Number(project.progress) || 0
                            )
                        );

                        const progressEnd =
                            rawStart +
                            duration * progress / 100;

                        const visibleProgress =
                            Math.max(
                                0,
                                Math.min(
                                    visibleEnd,
                                    progressEnd
                                ) - visibleStart
                            );

                        const barWidth =
                            (visibleEnd - visibleStart) *
                            dayWidth;

                        const color =
                            statusColors[project.status] ||
                            '#64748b';

                        return (
                            <div
                                key={project.id}
                                className="group flex border-b last:border-b-0"
                            >

                                {/* STICKY PROJECT NAME */}

                                <div className="sticky left-0 z-20 flex min-h-[76px] w-[280px] shrink-0 flex-col justify-center border-r bg-card px-4 py-3 group-hover:bg-muted">

                                    <span className="font-mono text-[10px] text-muted-foreground">
                                        {project.project_code}
                                    </span>

                                    <Link
                                        href={`/planner/projects?project=${project.id}`}
                                        className="mt-0.5 line-clamp-2 text-xs font-medium hover:underline"
                                    >
                                        {project.project_name}
                                    </Link>

                                    <div className="mt-1 flex items-center gap-2">
                                        <span
                                            className="h-2 w-2 rounded-full"
                                            style={{
                                                backgroundColor: color,
                                            }}
                                        />

                                        <span className="text-[10px] text-muted-foreground">
                                            {getStatusLabel(project)}
                                            {' · '}
                                            {progress}%
                                        </span>

                                        {project.is_overdue && (
                                            <span className="text-[10px] font-medium text-red-600">
                                                Overdue
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* TIMELINE ROW */}

                                <div
                                    className="relative shrink-0"
                                    style={{
                                        width: timelineWidth,
                                    }}
                                >

                                    {/* DAILY GRID */}

                                    <div className="absolute inset-0 flex">
                                        {days.map((day) => (
                                            <div
                                                key={day.toISOString()}
                                                className={`shrink-0 border-r ${
                                                    day.getDay() === 0 ||
                                                    day.getDay() === 6
                                                        ? 'bg-muted/60'
                                                        : ''
                                                }`}
                                                style={{
                                                    width: dayWidth,
                                                }}
                                            />
                                        ))}
                                    </div>

                                    {/* SCHEDULE BAR */}

                                    <Link
                                        href={`/planner/projects?project=${project.id}`}
                                        title={`${project.project_name}\nStart: ${formatDate(project.start_date)}\nTarget: ${formatDate(project.target_date)}\nProgress: ${progress}%`}
                                        className="absolute top-1/2 z-10 flex h-7 -translate-y-1/2 items-center overflow-hidden rounded-md border transition-opacity hover:opacity-80"
                                        style={{
                                            left:
                                                visibleStart *
                                                dayWidth,
                                            width: barWidth,
                                            backgroundColor:
                                                `${color}26`,
                                            borderColor:
                                                `${color}55`,
                                        }}
                                    >
                                        <div
                                            className="absolute inset-y-0 left-0 rounded-l"
                                            style={{
                                                width:
                                                    visibleProgress *
                                                    dayWidth,
                                                backgroundColor: color,
                                            }}
                                        />

                                        {barWidth >= 60 && (
                                            <span className="relative z-10 mx-auto rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                                                {progress}%
                                            </span>
                                        )}
                                    </Link>

                                    {/* CURRENT DATE LINE */}

                                    {showToday && (
                                        <div
                                            className="pointer-events-none absolute inset-y-0 z-20 border-l-2 border-dashed border-red-600"
                                            style={{
                                                left:
                                                    (todayIndex + 0.5) *
                                                    dayWidth,
                                            }}
                                        />
                                    )}
                                </div>
                            </div>
                        );
                    })}

                </div>
            </div>

            {/* EMPTY TIMELINE */}

            {visibleProjects.length === 0 && (
                <EmptyState
                    icon={CalendarDays}
                    title="No projects in this period"
                    description="Navigate to another date range or change the status filter."
                />
            )}

            {/* LEGEND */}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t p-4">

                {Object.entries(statusColors).map(
                    ([status, color]) => (
                        <div
                            key={status}
                            className="flex items-center gap-2"
                        >
                            <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{
                                    backgroundColor: color,
                                }}
                            />

                            <span className="text-xs text-muted-foreground">
                                {statusLabels[status]}
                            </span>
                        </div>
                    )
                )}

                <div className="flex items-center gap-2">
                    <span className="h-3 border-l-2 border-dashed border-red-600" />

                    <span className="text-xs text-muted-foreground">
                        Today
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-sm border bg-muted" />

                    <span className="text-xs text-muted-foreground">
                        Weekend
                    </span>
                </div>
            </div>

            <div className="border-t bg-muted/20 px-4 py-3 text-[11px] text-muted-foreground">
                Schedule bars represent planned project
                durations. Solid segments indicate
                reported progress, not elapsed time.
            </div>
        </section>
    );
}

// ==========================================
// PROJECT ACTION ITEM
// ==========================================

function ProjectAction({
    project,
}: {
    project: Project;
}) {
    let message = 'Review project requirements';

    if (project.is_overdue) {
        message = 'Target completion date exceeded';
    } else if (project.status === 'on_hold') {
        message =
            project.hold_reason ||
            'Resolve project hold';
    } else if (!project.bom_ready) {
        message =
            'Awaiting confirmed BOM from Survey & Design';
    } else if (
        project.current_stage ===
        'material_requisition'
    ) {
        message =
            'Review material requisition requirements';
    } else if (!project.has_schedule) {
        message = 'Complete project schedule';
    }

    return (
        <Link
            href={`/planner/projects?project=${project.id}`}
            className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50"
        >
            <div className="rounded-md bg-amber-500/10 p-2.5">
                <ClipboardList
                    size={18}
                    className="text-amber-600"
                />
            </div>

            <div className="min-w-0 flex-1">
                <p className="text-[10px] text-muted-foreground">
                    {project.project_code}
                </p>

                <p className="mt-0.5 text-sm font-medium">
                    {project.project_name}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                    {message}
                </p>
            </div>

            <ChevronRight
                size={16}
                className="shrink-0 text-muted-foreground"
            />
        </Link>
    );
}

// ==========================================
// DEADLINE ITEM
// ==========================================

function DeadlineItem({
    project,
}: {
    project: Project;
}) {
    if (!project.target_date) return null;

    const date = parseDate(
        project.target_date
    );

    const remaining = differenceInDays(
        date,
        startOfDay(new Date())
    );

    return (
        <Link
            href={`/planner/projects?project=${project.id}`}
            className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50"
        >
            <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md border bg-muted/40">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                    {date.toLocaleDateString(
                        'en-PH',
                        {
                            month: 'short',
                        }
                    )}
                </span>

                <span className="text-lg font-semibold leading-none">
                    {date.getDate()}
                </span>
            </div>

            <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                    {project.project_name}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                    Target completion
                    {' · '}
                    {getStatusLabel(project)}
                </p>
            </div>

            <span className={`whitespace-nowrap text-xs font-medium ${
                remaining <= 3
                    ? 'text-amber-600'
                    : 'text-muted-foreground'
            }`}>
                {remaining < 0
                    ? 'Overdue'
                    : remaining === 0
                      ? 'Due today'
                      : `${remaining}d left`}
            </span>
        </Link>
    );
}

// ==========================================
// PROJECT ISSUE LIST
// ==========================================

function ProjectIssueList({
    title,
    description,
    projects,
    icon: Icon,
    emptyTitle,
    overdue = false,
}: {
    title: string;
    description: string;
    projects: Project[];
    icon: typeof AlertCircle;
    emptyTitle: string;
    overdue?: boolean;
}) {
    return (
        <div className="overflow-hidden rounded-lg border bg-card">

            <div className="flex items-center justify-between gap-3 border-b p-4">
                <div>
                    <h2 className="text-sm font-semibold">
                        {title}
                    </h2>

                    <p className="mt-1 text-xs text-muted-foreground">
                        {description}
                    </p>
                </div>

                <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                    {projects.length}
                </span>
            </div>

            {projects.length === 0 ? (
                <EmptyState
                    icon={CheckCircle2}
                    title={emptyTitle}
                    description="No records requiring attention."
                />
            ) : (
                <div className="divide-y">
                    {projects.slice(0, 5).map(
                        (project) => (
                            <Link
                                key={project.id}
                                href={`/planner/projects?project=${project.id}`}
                                className="flex items-center gap-3 p-4 hover:bg-muted/50"
                            >
                                <div className={`rounded-md p-2 ${
                                    overdue
                                        ? 'bg-red-500/10 text-red-600'
                                        : 'bg-amber-500/10 text-amber-600'
                                }`}>
                                    <Icon size={18} />
                                </div>

                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium">
                                        {project.project_name}
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {overdue
                                            ? `Target: ${formatDate(project.target_date)}`
                                            : 'Missing or invalid schedule'}
                                    </p>
                                </div>

                                <ChevronRight
                                    size={15}
                                    className="text-muted-foreground"
                                />
                            </Link>
                        )
                    )}
                </div>
            )}
        </div>
    );
}

// ==========================================
// EMPTY STATE
// ==========================================

function EmptyState({
    icon: Icon,
    title,
    description,
}: {
    icon: typeof Clock;
    title: string;
    description: string;
}) {
    return (
        <div className="flex flex-col items-center px-5 py-10 text-center">
            <div className="mb-3 rounded-full bg-muted p-3">
                <Icon
                    size={26}
                    className="text-muted-foreground"
                />
            </div>

            <p className="text-sm font-medium">
                {title}
            </p>

            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                {description}
            </p>
        </div>
    );
}
// Presentation-only planning data. No backend writes.
function PlanningPreview({ projects }: { projects: Project[] }) {
    const today = startOfDay(new Date());
    const [expanded, setExpanded] = useState<string | null>(null);
    const [selected, setSelected] = useState(0);
    const [required, setRequired] = useState(6);
    const [duration, setDuration] = useState(3);
    const active = projects.filter(p => p.status === 'ongoing');
    const candidates = projects.filter(p => !['completed', 'ongoing'].includes(p.status));
    const teams = [0, 1, 2].map((i) => ({ name: `Team ${String.fromCharCode(65+i)}`, project: active[i]?.project_name ?? `Demo project ${i+1}`, end: [2,6,9][i], members: Array.from({length:6}, (_,j) => `Worker ${String(i*6+j+1).padStart(2,'0')}`) }));
    const workers = Array.from({length:24}, (_,i) => ({ id:i+1, until: i<18 ? teams[Math.floor(i/6)].end : -1, reserved: i>=18 && i<22 }));
    const free = (day:number) => workers.filter(w => day>w.until && !(w.reserved && day>=4 && day<=8)).length;
    const date = (day:number) => addDays(today,day).toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'});
    const rows = (candidates.length ? candidates.slice(0,5) : []).map((p,i) => ({ name:p.project_name, bom:p.bom_ready, hold:p.status==='on_hold', material:[100,85,60,40,100][i], delivery:[0,3,7,10,0][i], demand:[6,8,4,6,5][i] }));
    const demoRows = rows.length ? rows : [{name:'Demo deployment',bom:true,hold:false,material:85,delivery:3,demand:6}];
    const chosen = demoRows[Math.min(selected,demoRows.length-1)];
    const earliest = Array.from({length:30},(_,i)=>i).find(d => d>=chosen.delivery && Array.from({length:duration},(_,j)=>d+j).every(day=>free(day)>=required));
    const panel = 'min-w-0 overflow-hidden rounded-lg border bg-card';
    const header = 'border-b p-4';
    const cell = 'px-3 py-3 text-xs';
    const good = 'text-emerald-700 dark:text-emerald-400';
    const warn = 'text-amber-700 dark:text-amber-400';
    return <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs"><span className="font-semibold">Resource planning · Presentation preview</span><span className="text-muted-foreground">Worker assignments, material quantities and dates are simulated.</span></div>
        <section className="grid items-start gap-4 2xl:grid-cols-2">
            <div className={panel}>
                <div className={header}><h2 className="text-sm font-semibold">Manpower &amp; Team Availability</h2><p className="mt-1 text-xs text-muted-foreground">Dynamic project teams · next free dates</p></div>
                <div className="grid grid-cols-3 gap-2 p-4">{[['Total workers',24],['Available today',free(0)],['Deployed',18]].map(([label,value])=><div key={label} className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div>)}</div>
                <div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-muted/50 text-muted-foreground"><tr>{['Team','Current assignment','Workers','Next free date'].map(t=><th key={t} className={cell}>{t}</th>)}</tr></thead><tbody className="divide-y">{teams.map(t=><tr key={t.name}><td className={cell}><button type="button" aria-expanded={expanded===t.name} onClick={()=>setExpanded(expanded===t.name?null:t.name)} className="font-semibold text-red-700 hover:underline dark:text-red-400">{t.name} ›</button></td><td className={cell}>{t.project}</td><td className={cell}>{t.members.length}</td><td className={`${cell} ${good} font-semibold`}>{date(t.end+1)}</td></tr>)}<tr><td className={cell}>Unassigned</td><td className={cell}>Available pool</td><td className={cell}>6</td><td className={`${cell} ${good}`}>Today</td></tr></tbody></table></div>
                {teams.filter(t=>t.name===expanded).map(t=><div key={t.name} className="m-4 rounded-md border bg-muted/30 p-3"><p className="mb-2 text-xs font-semibold">{t.name} · Current members</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{t.members.map((m,i)=><div key={m} className="rounded border bg-card p-2 text-xs">{m}<p className="text-muted-foreground">{i===0?'Team lead':'Field worker'}</p></div>)}</div></div>)}
                <p className="border-t p-3 text-xs text-muted-foreground">4 available workers have a future reservation. Teams return to the worker pool after completion.</p>
            </div>
            <div className={panel}><div className={header}><h2 className="text-sm font-semibold">Deployment Readiness</h2><p className="mt-1 text-xs text-muted-foreground">BOM status from project records; other checks simulated</p></div><div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-muted/50 text-muted-foreground"><tr>{['Project','BOM','Materials','Manpower','Status'].map(t=><th key={t} className={cell}>{t}</th>)}</tr></thead><tbody className="divide-y">{demoRows.map((r,i)=>{const ready=r.bom&&!r.hold&&r.material===100&&free(0)>=r.demand;return <tr key={i}><td className={cell}>{r.name}</td><td className={`${cell} ${r.bom?good:warn}`}>{r.bom?'Ready':'Pending'}</td><td className={cell}>{r.material}%</td><td className={cell}>{r.demand} needed</td><td className={`${cell} ${ready?good:warn} font-medium`}>{r.hold?'On hold':ready?'Ready':'Pending'}</td></tr>})}</tbody></table></div><p className="border-t p-3 text-xs text-muted-foreground">Readiness is illustrative, not a warehouse confirmation.</p></div>
        </section>
        <section className="grid items-start gap-4 2xl:grid-cols-2">
            <div className={panel}><div className={header}><h2 className="text-sm font-semibold">Upcoming Manpower Capacity</h2><p className="mt-1 text-xs text-muted-foreground">Forecast includes future worker reservations</p></div><div className="space-y-4 p-4">{[0,3,7,10,14].map((d,i)=>{const available=free(d), demand=[10,16,8,6,8][i];return <div key={d}><div className="mb-2 flex justify-between gap-2 text-xs"><span className="font-medium">{date(d)}</span><span className={available<demand?warn:good}>{Math.abs(available-demand)} {available<demand?'short':'surplus'}</span></div>{[['Available',available,'bg-emerald-600'],['Required',demand,'bg-red-700']].map(([label,n,color])=><div key={label} className="mb-1 flex items-center gap-2 text-xs"><span className="w-16 text-muted-foreground">{label}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${color}`} style={{width:`${Number(n)/24*100}%`}} /></div><span className="w-6 text-right tabular-nums">{n}</span></div>)}</div>})}</div></div>
            <div className={panel}><div className={header}><h2 className="text-sm font-semibold">Material Bottlenecks</h2><p className="mt-1 text-xs text-muted-foreground">Simulated warehouse fulfillment and target deliveries</p></div><div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-muted/50"><tr>{['Project','Fulfillment','Target delivery'].map(t=><th key={t} className={cell}>{t}</th>)}</tr></thead><tbody className="divide-y">{demoRows.filter(r=>r.material<100).map((r,i)=><tr key={i}><td className={cell}>{r.name}</td><td className={cell}>{r.material}%<div className="mt-1 h-1.5 rounded bg-muted"><div className="h-full rounded bg-red-700" style={{width:`${r.material}%`}}/></div></td><td className={cell}>{date(r.delivery)}</td></tr>)}</tbody></table></div><div className="space-y-3 border-t p-4"><h3 className="text-sm font-semibold">Earliest Feasible Deployment</h3><select aria-label="Select project" className="w-full rounded-md border bg-background p-2 text-xs" value={selected} onChange={e=>{const i=Number(e.target.value);setSelected(i);setRequired(demoRows[i].demand)}}>{demoRows.map((r,i)=><option key={i} value={i}>{r.name}</option>)}</select><div className="grid grid-cols-2 gap-3"><label className="text-xs">Workers required<input type="number" min={1} max={24} value={required} onChange={e=>setRequired(Math.max(1,Math.min(24,Number(e.target.value)||1)))} className="mt-1 w-full rounded-md border bg-background p-2"/></label><label className="text-xs">Duration (calendar days)<input type="number" min={1} max={30} value={duration} onChange={e=>setDuration(Math.max(1,Math.min(30,Number(e.target.value)||1)))} className="mt-1 w-full rounded-md border bg-background p-2"/></label></div><div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Suggested earliest start · demo</p><p className="mt-1 text-lg font-semibold">{!chosen.bom?'Awaiting BOM':chosen.hold?'Resolve project hold':earliest===undefined?'No capacity in next 30 days':date(earliest)}</p><p className="mt-1 text-xs text-muted-foreground">Material target: {date(chosen.delivery)} · assumes interchangeable workers and calendar-day scheduling.</p></div></div></div>
        </section>
    </div>;
}
