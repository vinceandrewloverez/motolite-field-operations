
import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';

import {
    FolderKanban,
    Users,
    ClipboardList,
    ShieldCheck,
    QrCode,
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

type TaskStatus = 'completed' | 'partial' | 'pending';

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
    pendingReports: number;
    tasks: DailyTask[];
};

// ==========================================
// FRONTEND PREVIEW DATA
// ==========================================

const projects: Project[] = [
    {
        id: 1,
        code: 'PRJ-2026-001',
        name: 'KFC Bay Laguna',
        location: 'Bay, Laguna',
        team: 'Team A',
        status: 'In Progress',
        startDate: '2026-12-05',
        targetDate: '2026-12-15',
        progress: 65,
        workers: 10,
        present: 8,
        timeOut: 0,
        pendingReports: 1,
        tasks: [
            {
                title: 'Worker Time-In',
                description: '8 of 10 workers recorded',
                status: 'partial',
                href: '/foreman/qr-attendance',
            },
            {
                title: 'Toolbox Talk',
                description: 'Safety briefing completed at 8:15 AM',
                status: 'completed',
                href: '/foreman/toolbox-talk',
            },
            {
                title: 'Service Report',
                description: 'Daily service report awaiting submission',
                status: 'pending',
                href: '/foreman/service-reports',
            },
            {
                title: 'Weather Log',
                description: 'Weather conditions not yet recorded',
                status: 'pending',
                href: '/foreman/weather-logs',
            },
            {
                title: 'Worker Time-Out',
                description: 'Record attendance at the end of shift',
                status: 'pending',
                href: '/foreman/qr-attendance',
            },
        ],
    },
    {
        id: 2,
        code: 'PRJ-2026-002',
        name: 'KFC Marisol',
        location: 'Angeles City, Pampanga',
        team: 'Team B',
        status: 'Scheduled',
        startDate: '2026-12-16',
        targetDate: '2026-12-22',
        progress: 0,
        workers: 6,
        present: 0,
        timeOut: 0,
        pendingReports: 0,
        tasks: [],
    },
];

const attendance = [
    { id: 1, name: 'Juan Dela Cruz', role: 'Installer', timeIn: '7:45 AM' },
    { id: 2, name: 'Mark Santos', role: 'Electrician', timeIn: '7:48 AM' },
    { id: 3, name: 'John Reyes', role: 'Installer', timeIn: '7:50 AM' },
    { id: 4, name: 'Michael Garcia', role: 'Technician', timeIn: '7:52 AM' },
    { id: 5, name: 'Daniel Mendoza', role: 'Installer', timeIn: '7:55 AM' },
    { id: 6, name: 'Joseph Cruz', role: 'Installer', timeIn: '7:56 AM' },
    { id: 7, name: 'Carlo Ramos', role: 'Technician', timeIn: '7:58 AM' },
    { id: 8, name: 'James Flores', role: 'Installer', timeIn: '8:00 AM' },
    { id: 9, name: 'Patrick Lim', role: 'Installer', timeIn: null },
    { id: 10, name: 'Anthony Torres', role: 'Electrician', timeIn: null },
];

const quickActions = [
    {
        title: 'QR Attendance',
        description: 'Record worker time-in and time-out',
        icon: QrCode,
        href: '/foreman/qr-attendance',
        color: 'text-blue-600 dark:text-blue-400',
        background: 'bg-blue-500/10',
    },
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
        href: '/foreman/assigned-projects',
        color: 'text-slate-600 dark:text-slate-400',
        background: 'bg-slate-500/10',
    },
    {
        title: 'Site Acceptance',
        description: 'Submit completion documentation',
        icon: ClipboardCheck,
        href: '/foreman/site-acceptance',
        color: 'text-red-700 dark:text-red-400',
        background: 'bg-red-500/10',
    },
];

// ==========================================
// FORMATTERS
// ==========================================

function formatDate(value: string) {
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
    const [selectedProjectId, setSelectedProjectId] =
        useState(projects[0].id);

    const project =
        projects.find(item => item.id === selectedProjectId) ??
        projects[0];

    const today = new Date().toLocaleDateString('en-PH', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
    });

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
        project.id === 1 ? attendance : [];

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
            label: 'Pending Reports',
            value: project.pendingReports,
            description: 'Awaiting submission',
            icon: ClipboardList,
            color: 'text-amber-600 dark:text-amber-400',
        },
        {
            label: 'Toolbox Talk',
            value:
                project.status === 'Scheduled'
                    ? 'Upcoming'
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

            <main className="min-h-full min-w-0 space-y-5 bg-background p-4 text-foreground md:p-6">

                {/* PAGE HEADER */}

                <header className="flex flex-wrap items-center justify-between gap-3">

                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                            Field Operations
                        </p>

                        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                            Foreman Dashboard
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Monitor deployments, workforce attendance,
                            and daily site operations.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <CalendarDays size={15} />
                        {today}
                    </div>

                </header>

                {/* PREVIEW NOTICE */}

                <div className="rounded-md border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
                    Frontend preview — project, attendance,
                    and operational records are sample data.
                </div>

                {/* PROJECT SELECTOR */}

                <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">

                    <div className="flex items-center gap-3">

                        <div className="rounded-md bg-red-500/10 p-2.5">
                            <HardHat
                                size={20}
                                className="text-red-700 dark:text-red-400"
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
                        value={selectedProjectId}
                        onChange={event =>
                            setSelectedProjectId(
                                Number(event.target.value)
                            )
                        }
                        className="h-9 min-w-[220px] max-w-full rounded-md border border-input bg-background px-3 text-xs"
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

                </section>

                {/* STATISTICS */}

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                    {statistics.map(stat => (
                        <div
                            key={stat.label}
                            className="min-w-0 rounded-lg border bg-card p-4"
                        >

                            <div className="flex items-center justify-between gap-2">

                                <p className="text-xs text-muted-foreground">
                                    {stat.label}
                                </p>

                                <stat.icon
                                    size={17}
                                    className={`shrink-0 ${stat.color}`}
                                />

                            </div>

                            <p className={`mt-2 text-2xl font-semibold tabular-nums ${stat.color}`}>
                                {stat.value}
                            </p>

                            <p className="mt-1 text-[11px] text-muted-foreground">
                                {stat.description}
                            </p>

                        </div>
                    ))}

                </section>

                {/* PROJECT AND DAILY OPERATIONS */}

                <div className="grid min-w-0 gap-4 xl:grid-cols-2">

                    {/* CURRENT DEPLOYMENT */}

                    <section className="min-w-0 rounded-lg border bg-card">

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
                                        className="h-full rounded-full bg-red-700 transition-all"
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
                                <Link href="/foreman/assigned-projects">
                                    View Assigned Projects
                                    <ArrowRight size={15} />
                                </Link>
                            </Button>

                        </div>

                    </section>

                    {/* DAILY OPERATIONAL CHECKLIST */}

                    <section className="min-w-0 rounded-lg border bg-card">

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
                                    href={task.href}
                                    className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/30"
                                >

                                    {task.status === 'completed' ? (
                                        <CheckCircle2
                                            size={19}
                                            className="shrink-0 text-emerald-600 dark:text-emerald-400"
                                        />
                                    ) : task.status === 'partial' ? (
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

                    </section>

                </div>

                {/* QUICK ACTIONS */}

                <section className="min-w-0 rounded-lg border bg-card">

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
                                href={action.href}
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

                </section>

                {/* WORKFORCE ATTENDANCE */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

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

                            <Link href="/foreman/qr-attendance">
                                <QrCode size={15} />
                                QR Attendance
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
                            label="Timed In"
                            value={project.present}
                            color="text-emerald-600 dark:text-emerald-400"
                        />

                        <AttendanceSummary
                            label="Not Timed In"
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
                                            —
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
                                                once workers begin scanning.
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
                            href="/foreman/qr-attendance"
                            className="flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline dark:text-red-400"
                        >
                            View Attendance
                            <ArrowRight size={13} />
                        </Link>

                    </div>

                </section>

                {/* ASSIGNED PROJECTS OVERVIEW */}

                <section className="min-w-0 overflow-hidden rounded-lg border bg-card">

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
                            <Link href="/foreman/assigned-projects">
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

                </section>

            </main>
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
    };

    const labels: Record<TaskStatus, string> = {
        completed: 'Completed',
        partial: 'Partial',
        pending: 'Pending',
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
