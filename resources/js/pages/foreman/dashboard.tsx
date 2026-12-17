import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Card } from '@/components/ui/card';

import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';

import {
    FolderKanban,
    Users,
    ClipboardList,
    ShieldCheck,
    CloudSun,
    ClipboardCheck,
    ArrowRight,
    CalendarDays,
    MapPin,
    Clock,
    CheckCircle2,
    Circle,
    AlertCircle,
    HardHat,
    FileText,
} from 'lucide-react';

import { Button } from '@/components/ui/button';

// ==========================================
// TYPES
// ==========================================

type TaskStatus = 'completed' | 'partial' | 'pending' | 'overdue' | 'unavailable';

type DailyTask = {
    title: string;
    description: string;
    status: TaskStatus;
    href: string;
};

type Project = {
    id: number;
    code: string;
    name: string;
    location: string;
    team: string;
    status: string;
    startDate: string;
    targetDate: string;
    progress: number;
    workers: number;
    present: number;
    timeOut: number;
    pendingReports: number | null;
    overdue: number;
    scheduledToday: boolean;
    attendance: AttendanceRecord[];
    tasks: DailyTask[];
};

// ==========================================
// FRONTEND PREVIEW DATA
// ==========================================

type AttendanceRecord = { id: number; name: string; role: string; timeIn: string | null; timeOut: string | null; status: string };
type DashboardProps = { projects?: Project[]; today?: string };

const quickActions = [
    {
        title: 'Toolbox Talk',
        description: 'Record daily safety briefings',
        icon: ShieldCheck,
        href: '/foreman/toolbox-talk',
        color: 'text-emerald-600 dark:text-emerald-400',
        background: 'bg-emerald-500/10',
    },
    {
        title: 'Service Reports',
        description: 'Document site activities',
        icon: FileText,
        href: '/foreman/service-reports',
        color: 'text-indigo-600 dark:text-indigo-400',
        background: 'bg-indigo-500/10',
    },
    {
        title: 'Weather Logs',
        description: 'Record site weather conditions',
        icon: CloudSun,
        href: '/foreman/weather-logs',
        color: 'text-amber-600 dark:text-amber-400',
        background: 'bg-amber-500/10',
    },
    {
        title: 'Assigned Projects',
        description: 'Review deployment and team details',
        icon: FolderKanban,
        href: '/foreman/projects',
        color: 'text-slate-600 dark:text-slate-400',
        background: 'bg-slate-500/10',
    },
    {
        title: 'Site Acceptance',
        description: 'Submit completion documentation',
        icon: ClipboardCheck,
        href: '/foreman/site-acceptance',
        color: 'text-muted-foreground',
        background: 'bg-muted',
    },
];

// ==========================================
// FORMATTERS
// ==========================================

function formatDate(value: string) {
    if (!value) return 'Not scheduled';
    return new Date(`${value}T00:00:00+08:00`).toLocaleDateString(
        'en-PH',
        {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'Asia/Manila',
        }
    );
}

// ==========================================
// FOREMAN DASHBOARD
// ==========================================

export default function ForemanDashboard() {
    const { projects = [], today: serverToday } = usePage<DashboardProps>().props;
    const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

    const project =
        projects.find(item => item.id === selectedProjectId) ??
        projects[0];

    const today = (serverToday ? new Date(`${serverToday}T00:00:00+08:00`) : new Date()).toLocaleDateString('en-PH', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
    });

    if (!project) return <><Head title="Foreman Dashboard"/><PageContainer><PageHeader eyebrow="Field Operations" title="Foreman Dashboard" description="Monitor deployments and daily site operations."/><Card className="p-6"><p className="font-medium">No deployment data available</p><p className="text-sm text-muted-foreground">No assignments were returned, or the dashboard backend is not connected yet.</p><Button asChild variant="outline"><Link href="/foreman/toolbox-talk">Open Toolbox Talk</Link></Button></Card></PageContainer></>;
    const toolboxUrl = `/foreman/toolbox-talk?deployment=${project.id}`;
    const activeProjects = projects.filter(
        item => item.status === 'In Progress'
    ).length;

    const completedTasks = project.tasks.filter(
        task => task.status === 'completed'
    ).length;

    const attendanceRate = project.workers
        ? Math.round((project.present / project.workers) * 100)
        : 0;

    const toolboxCompleted = project.tasks.some(
        task =>
            task.title === 'Toolbox Talk' &&
            task.status === 'completed'
    );

    const projectAttendance =
        project.attendance ?? [];

    const statistics = [
        {
            label: 'Assigned Projects',
            value: projects.length,
            description: `${activeProjects} active deployment`,
            icon: FolderKanban,
            color: 'text-foreground',
        },
        {
            label: 'Workers Present',
            value: `${project.present}/${project.workers}`,
            description:
                project.status === 'Scheduled'
                    ? 'Deployment not yet started'
                    : `${attendanceRate}% attendance recorded`,
            icon: Users,
            color: 'text-emerald-600 dark:text-emerald-400',
        },
        {
            label: 'Overdue Briefings',
            value: project.overdue,
            description: 'Past scheduled dates without submission',
            icon: ClipboardList,
            color: 'text-amber-600 dark:text-amber-400',
        },
        {
            label: 'Toolbox Talk',
            value:
                !project.scheduledToday
                    ? 'Not due today'
                    : toolboxCompleted
                      ? 'Completed'
                      : 'Pending',
            description: 'Daily safety briefing',
            icon: ShieldCheck,
            color: toolboxCompleted
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400',
        },
    ];

    return (
        <>
            <Head title="Foreman Dashboard" />

            <PageContainer>

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <PageHeader eyebrow="Field Operations" title="Foreman Dashboard" description="Monitor deployments, workforce attendance, and daily site operations." />

                    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <CalendarDays size={15} />
                        {today}
                    </div>

                </header>

                {/* PROJECT SELECTOR */}

                <Card className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 gap-0 shadow-none">

                    <div className="flex items-center gap-3">

                        <div className="rounded-md bg-muted p-2.5">
                            <HardHat
                                size={20}
                                className="text-muted-foreground"
                            />
                        </div>

                        <div>
                            <p className="text-sm font-semibold">
                                Project Workspace
                            </p>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Select a project to view its site operations.
                            </p>
                        </div>

                    </div>

                    <select
                        aria-label="Select assigned project"
                        value={project.id}
                        onChange={event =>
                            setSelectedProjectId(
                                Number(event.target.value)
                            )
                        }
                        className="h-9 w-full sm:w-auto max-w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                        {projects.map(item => (
                            <option
                                key={item.id}
                                value={item.id}
                            >
                                {item.name} — {item.team}
                            </option>
                        ))}
                    </select>

                </Card>

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    {statistics.map(stat => (
                        <StatCard key={stat.label} title={stat.label} value={stat.value} icon={stat.icon} description={stat.description} />
                    ))}

                </section>

                {/* PROJECT AND DAILY OPERATIONS */}

                <div className="grid min-w-0 gap-4 xl:grid-cols-2">

                    {/* CURRENT DEPLOYMENT */}

                    <Card className="min-w-0 rounded-lg border bg-card gap-0 py-0 shadow-none">

                        <div className="flex items-center justify-between gap-3 border-b p-4">

                            <div>
                                <h2 className="flex items-center gap-2 text-sm font-semibold">
                                    <FolderKanban
                                        size={17}
                                        className="text-muted-foreground"
                                    />
                                    Selected Deployment
                                </h2>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Project assignment and progress.
                                </p>
                            </div>

                            <ProjectStatus status={project.status} />

                        </div>

                        <div className="space-y-5 p-4">

                            <div>

                                <p className="font-mono text-[11px] text-muted-foreground">
                                    {project.code}
                                </p>

                                <h3 className="mt-1 text-lg font-semibold">
                                    {project.name}
                                </h3>

                                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <MapPin size={14} />
                                    {project.location}
                                </p>

                            </div>

                            <div className="grid grid-cols-2 gap-3">

                                <Info
                                    label="Assigned Team"
                                    value={project.team}
                                />

                                <Info
                                    label="Assigned Workers"
                                    value={`${project.workers} workers`}
                                />

                                <Info
                                    label="Deployment Start"
                                    value={formatDate(project.startDate)}
                                />

                                <Info
                                    label="Target Completion"
                                    value={formatDate(project.targetDate)}
                                />

                            </div>

                            {/* PROJECT PROGRESS */}

                            <div className="space-y-2">

                                <div className="flex items-center justify-between">

                                    <p className="text-xs font-medium">
                                        Project Progress
                                    </p>

                                    <span className="text-xs font-semibold">
                                        {project.progress}%
                                    </span>

                                </div>

                                <div
                                    role="progressbar"
                                    aria-label="Project progress"
                                    aria-valuenow={project.progress}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    className="h-2 overflow-hidden rounded-full bg-muted"
                                >
                                    <div
                                        className="h-full rounded-full bg-primary transition-all"
                                        style={{
                                            width: `${project.progress}%`,
                                        }}
                                    />
                                </div>

                            </div>

                            <Button
                                asChild
                                variant="outline"
                                className="w-full"
                            >
                                <Link href="/foreman/projects">
                                    View Assigned Projects
                                    <ArrowRight size={15} />
                                </Link>
                            </Button>

                        </div>

                    </Card>

                    {/* DAILY OPERATIONAL CHECKLIST */}

                    <Card className="min-w-0 rounded-lg border bg-card gap-0 py-0 shadow-none">

                        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                            <div>
                                <h2 className="flex items-center gap-2 text-sm font-semibold">
                                    <ClipboardCheck
                                        size={17}
                                        className="text-muted-foreground"
                                    />
                                    Daily Operational Checklist
                                </h2>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Required site activities and submissions.
                                </p>
                            </div>

                            <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium">
                                {completedTasks}/{project.tasks.length} completed
                            </span>

                        </div>

                        <div className="divide-y">

                            {project.tasks.map(task => (
                                <Link
                                    key={task.title}
                                    href={task.title === 'Toolbox Talk' ? toolboxUrl : task.href}
                                    className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/30"
                                >

                                    {task.status === 'completed' ? (
                                        <CheckCircle2
                                            size={19}
                                            className="shrink-0 text-emerald-600 dark:text-emerald-400"
                                        />
                                    ) : task.status === 'overdue' ? <AlertCircle size={19} className="shrink-0 text-red-600" /> : task.status === 'partial' ? (
                                        <AlertCircle
                                            size={19}
                                            className="shrink-0 text-amber-600 dark:text-amber-400"
                                        />
                                    ) : (
                                        <Circle
                                            size={19}
                                            className="shrink-0 text-muted-foreground"
                                        />
                                    )}

                                    <div className="min-w-0 flex-1">

                                        <p className="text-xs font-medium">
                                            {task.title}
                                        </p>

                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                            {task.description}
                                        </p>

                                    </div>

                                    <TaskBadge status={task.status} />

                                    <ArrowRight
                                        size={14}
                                        className="shrink-0 text-muted-foreground"
                                    />

                                </Link>
                            ))}

                            {!project.tasks.length && (
                                <div className="px-4 py-16 text-center">

                                    <CalendarDays
                                        size={32}
                                        className="mx-auto mb-3 text-muted-foreground/50"
                                    />

                                    <p className="text-sm font-medium">
                                        Deployment not yet started
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Daily activities will be recorded
                                        once deployment begins.
                                    </p>

                                </div>
                            )}

                        </div>

                    </Card>

                </div>

                {/* QUICK ACTIONS */}

                <Card className="min-w-0 rounded-lg border bg-card gap-0 py-0 shadow-none">

                    <div className="border-b p-4">

                        <h2 className="text-sm font-semibold">
                            Quick Actions
                        </h2>

                        <p className="mt-1 text-xs text-muted-foreground">
                            Access frequently used field operations modules.
                        </p>

                    </div>

                    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">

                        {quickActions.map(action => (
                            <Link
                                key={action.title}
                                href={action.title === 'Toolbox Talk' ? toolboxUrl : action.href}
                                className="flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40"
                            >

                                <div className={`shrink-0 rounded-md p-2.5 ${action.background}`}>

                                    <action.icon
                                        size={19}
                                        className={action.color}
                                    />

                                </div>

                                <div className="min-w-0 flex-1">

                                    <p className="text-xs font-semibold">
                                        {action.title}
                                    </p>

                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                        {action.description}
                                    </p>

                                </div>

                                <ArrowRight
                                    size={15}
                                    className="shrink-0 text-muted-foreground"
                                />

                            </Link>
                        ))}

                    </div>

                </Card>

                {/* WORKFORCE ATTENDANCE */}

                <Card className="min-w-0 overflow-hidden rounded-lg border bg-card gap-0 py-0 shadow-none">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

                        <div>

                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <Users
                                    size={17}
                                    className="text-muted-foreground"
                                />
                                Today's Workforce Attendance
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                {project.name} — {project.team}
                            </p>

                        </div>

                        <Button asChild size="sm">

                            <Link href={toolboxUrl}>
                                <ShieldCheck size={15} />
                                Toolbox Talk Attendance
                            </Link>

                        </Button>

                    </div>

                    {/* ATTENDANCE SUMMARY */}

                    <div className="grid grid-cols-2 gap-3 border-b p-4 sm:grid-cols-4">

                        <AttendanceSummary
                            label="Assigned"
                            value={project.workers}
                            color="text-foreground"
                        />

                        <AttendanceSummary
                            label="Present / Late"
                            value={project.present}
                            color="text-emerald-600 dark:text-emerald-400"
                        />

                        <AttendanceSummary
                            label="Other / Unmarked"
                            value={project.workers - project.present}
                            color="text-amber-600 dark:text-amber-400"
                        />

                        <AttendanceSummary
                            label="Timed Out"
                            value={project.timeOut}
                            color="text-blue-600 dark:text-blue-400"
                        />

                    </div>

                    {/* ATTENDANCE TABLE */}

                    <div className="w-full min-w-0 overflow-x-auto">

                        <table className="w-full text-left text-sm">

                            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">

                                <tr>
                                    {[
                                        'Worker',
                                        'Designation',
                                        'Time In',
                                        'Time Out',
                                        'Attendance Status',
                                    ].map(heading => (
                                        <th
                                            key={heading}
                                            className="whitespace-nowrap px-4 py-3 font-medium"
                                        >
                                            {heading}
                                        </th>
                                    ))}
                                </tr>

                            </thead>

                            <tbody className="divide-y">

                                {projectAttendance.map(worker => (
                                    <tr
                                        key={worker.id}
                                        className="hover:bg-muted/30"
                                    >

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <div className="flex items-center gap-2.5">

                                                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">

                                                    {worker.name
                                                        .split(' ')
                                                        .slice(0, 2)
                                                        .map(word => word[0])
                                                        .join('')}

                                                </div>

                                                <span className="text-xs font-medium">
                                                    {worker.name}
                                                </span>

                                            </div>

                                        </td>

                                        <td className="px-4 py-3 text-xs">
                                            {worker.role}
                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums">

                                            {worker.timeIn ? (
                                                <span className="flex items-center gap-1.5">
                                                    <Clock
                                                        size={13}
                                                        className="text-muted-foreground"
                                                    />
                                                    {worker.timeIn}
                                                </span>
                                            ) : '—'}

                                        </td>

                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {worker.timeOut ?? "—"}
                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3">

                                            <span className={`inline-flex rounded-md border px-2 py-1 text-[11px] font-medium ${
                                                worker.timeIn
                                                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                                    : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                            }`}>

                                                {worker.timeIn
                                                    ? 'Present'
                                                    : 'Not Timed In'}

                                            </span>

                                        </td>

                                    </tr>
                                ))}

                                {!projectAttendance.length && (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-4 py-12 text-center"
                                        >

                                            <Users
                                                size={32}
                                                className="mx-auto mb-3 text-muted-foreground/50"
                                            />

                                            <p className="text-sm font-medium">
                                                No attendance records yet
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Attendance will appear
                                                after the daily Toolbox Talk is submitted.
                                            </p>

                                        </td>
                                    </tr>
                                )}

                            </tbody>

                        </table>

                    </div>

                    <div className="flex items-center justify-between gap-3 border-t px-4 py-3">

                        <p className="text-xs text-muted-foreground">
                            {projectAttendance.length} worker records
                        </p>

                        <Link
                            href={toolboxUrl}
                            className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:underline"
                        >
                            View Attendance
                            <ArrowRight size={13} />
                        </Link>

                    </div>

                </Card>

                {/* ASSIGNED PROJECTS OVERVIEW */}

                <Card className="min-w-0 overflow-hidden rounded-lg border bg-card gap-0 py-0 shadow-none">

                    <div className="flex items-center justify-between gap-3 border-b p-4">

                        <div>

                            <h2 className="text-sm font-semibold">
                                Assigned Projects
                            </h2>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Active and upcoming deployments.
                            </p>

                        </div>

                        <Button asChild variant="outline" size="sm">
                            <Link href="/foreman/projects">
                                View All
                                <ArrowRight size={14} />
                            </Link>
                        </Button>

                    </div>

                    <div className="divide-y">

                        {projects.map(item => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                    setSelectedProjectId(item.id)
                                }
                                className={`flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-muted/30 ${
                                    item.id === selectedProjectId
                                        ? 'bg-muted/30'
                                        : ''
                                }`}
                            >

                                <div className="flex items-center gap-3">

                                    <div className="rounded-md border bg-background p-2.5">
                                        <FolderKanban
                                            size={19}
                                            className="text-muted-foreground"
                                        />
                                    </div>

                                    <div>

                                        <p className="text-sm font-medium">
                                            {item.name}
                                        </p>

                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {item.team} · {item.workers} workers
                                        </p>

                                    </div>

                                </div>

                                <div className="flex items-center gap-3">

                                    <div className="text-right">

                                        <p className="text-[11px] text-muted-foreground">
                                            Target Completion
                                        </p>

                                        <p className="mt-1 text-xs font-medium">
                                            {formatDate(item.targetDate)}
                                        </p>

                                    </div>

                                    <ProjectStatus status={item.status} />

                                    <ArrowRight
                                        size={15}
                                        className="text-muted-foreground"
                                    />

                                </div>

                            </button>
                        ))}

                    </div>

                </Card>

            </PageContainer>
        </>
    );
}

// ==========================================
// SHARED COMPONENTS
// ==========================================

function Info({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-md border bg-muted/20 p-3">

            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 text-xs font-semibold">
                {value}
            </p>

        </div>
    );
}

function ProjectStatus({ status }: { status: string }) {
    const styles: Record<string, string> = {
        'In Progress':
            'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
        Scheduled:
            'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
        Completed:
            'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        'On Hold':
            'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    };

    return (
        <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${
            styles[status] ??
            'border-border bg-muted text-muted-foreground'
        }`}>
            {status}
        </span>
    );
}

function TaskBadge({ status }: { status: TaskStatus }) {
    const styles: Record<TaskStatus, string> = {
        completed:
            'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        partial:
            'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
        pending:
            'border-border bg-muted text-muted-foreground',
        overdue: 'border-red-500/20 bg-red-500/10 text-red-700',
        unavailable: 'border-border bg-muted text-muted-foreground',
    };

    const labels: Record<TaskStatus, string> = {
        completed: 'Completed',
        partial: 'Partial',
        pending: 'Pending',
        overdue: 'Overdue',
        unavailable: 'Not connected',
    };

    return (
        <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium ${styles[status]}`}>
            {labels[status]}
        </span>
    );
}

function AttendanceSummary({
    label,
    value,
    color,
}: {
    label: string;
    value: number;
    color: string;
}) {
    return (
        <div className="rounded-md border bg-muted/20 p-3">

            <p className="text-[11px] text-muted-foreground">
                {label}
            </p>

            <p className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>
                {value}
            </p>

        </div>
    );
}
