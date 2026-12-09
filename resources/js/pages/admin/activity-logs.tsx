
import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    Activity,
    CalendarDays,
    LogIn,
    History,
    Search,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    X,
} from 'lucide-react';

type ActivityLog = {
    id: number;
    user_id: number | null;
    user_name: string | null;
    username: string | null;
    role: string | null;
    action: string;
    module: string;
    description: string;
    ip_address: string | null;
    created_at: string;
};

type PageProps = {
    logs: ActivityLog[];
    stats: {
        totalActivities: number;
        todayActivities: number;
        loginEvents: number;
    };
};

const roleLabels: Record<string, string> = {
    system_admin: 'System Admin',
    designer: 'Designer',
    project_planner: 'Planner / Manager',
    foreman: 'Foreman / Leadman',
    worker: 'Worker',
    warehouseman: 'Warehouseman',
};

const actionStyles: Record<string, string> = {
    login: 'border-green-200 bg-green-50 text-green-700',
    logout: 'border-zinc-200 bg-zinc-100 text-zinc-600',
    create: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    update: 'border-blue-200 bg-blue-50 text-blue-700',
    delete: 'border-red-200 bg-red-50 text-red-700',
};

const inputClass =
    'h-9 rounded-md border border-zinc-300 bg-white px-3 text-xs text-zinc-900 outline-none focus:border-red-700 focus:ring-2 focus:ring-red-100';

export default function ActivityLogs() {
    const { logs = [], stats } =
        usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [action, setAction] = useState('all');
    const [module, setModule] = useState('all');
    const [role, setRole] = useState('all');
    const [page, setPage] = useState(1);
    const [refreshing, setRefreshing] = useState(false);

    const pageSize = 15;

    const modules = [
        ...new Set(logs.map((log) => log.module)),
    ].sort();

    const filteredLogs = logs.filter((log) => {
        const query = search.trim().toLowerCase();

        const matchesSearch = [
            log.user_name ?? '',
            log.username ?? '',
            log.description,
            log.action,
            log.module,
            log.ip_address ?? '',
            roleLabels[log.role ?? ''] ?? '',
        ].some((value) =>
            value.toLowerCase().includes(query),
        );

        return (
            matchesSearch &&
            (action === 'all' || log.action === action) &&
            (module === 'all' || log.module === module) &&
            (role === 'all' || log.role === role)
        );
    });

    const totalPages = Math.max(
        1,
        Math.ceil(filteredLogs.length / pageSize),
    );

    const currentPage = Math.min(page, totalPages);
    const startIndex = (currentPage - 1) * pageSize;

    const visibleLogs = filteredLogs.slice(
        startIndex,
        startIndex + pageSize,
    );

    const statistics = [
        {
            title: 'Total Activities',
            value: stats?.totalActivities ?? '—',
            description: 'All recorded system events',
            icon: Activity,
        },
        {
            title: "Today's Activities",
            value: stats?.todayActivities ?? '—',
            description: 'Events recorded today',
            icon: CalendarDays,
        },
        {
            title: 'Login Events',
            value: stats?.loginEvents ?? '—',
            description: 'Successful authentication events',
            icon: LogIn,
        },
    ];

    function refreshLogs() {
        router.reload({
            only: ['logs', 'stats'],
            onStart: () => setRefreshing(true),
            onFinish: () => setRefreshing(false),
        });
    }

    function clearFilters() {
        setSearch('');
        setAction('all');
        setModule('all');
        setRole('all');
        setPage(1);
    }

    function formatDate(value: string) {
        return new Date(value).toLocaleDateString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'Asia/Manila',
        });
    }

    function formatTime(value: string) {
        return new Date(value).toLocaleTimeString('en-PH', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
            timeZone: 'Asia/Manila',
        });
    }

    const hasFilters =
        search !== '' ||
        action !== 'all' ||
        module !== 'all' ||
        role !== 'all';

    return (
        <>
            <Head title="Activity Logs" />

            <div className="min-h-full bg-zinc-100 p-4 text-zinc-900 md:p-6">

                {/* PAGE HEADER */}
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                            Administration
                        </p>

                        <h1 className="mt-0.5 text-xl font-bold tracking-tight">
                            Activity Logs
                        </h1>

                        <p className="mt-1 text-xs text-zinc-500">
                            Monitor user activities and system changes.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={refreshLogs}
                        disabled={refreshing}
                        className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium transition hover:bg-zinc-50 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={14}
                            className={
                                refreshing ? 'animate-spin' : ''
                            }
                        />

                        {refreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>

                {/* STATISTICS */}
                <div className="mb-6 grid gap-3 sm:grid-cols-3">
                    {statistics.map((stat) => (
                        <div
                            key={stat.title}
                            className="rounded-lg border border-zinc-200 bg-white p-4"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-zinc-500">
                                    {stat.title}
                                </span>

                                <stat.icon
                                    size={18}
                                    className="text-zinc-400"
                                />
                            </div>

                            <p className="mt-2 text-2xl font-bold tracking-tight">
                                {stat.value}
                            </p>

                            <p className="mt-1 text-[11px] text-zinc-500">
                                {stat.description}
                            </p>
                        </div>
                    ))}
                </div>

                {/* ACTIVITY LOG TABLE */}
                <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">

                    {/* TABLE HEADER */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-4">
                        <div>
                            <h2 className="text-sm font-semibold">
                                System Activity
                            </h2>

                            <p className="mt-1 text-xs text-zinc-500">
                                Audit trail of recorded system events.
                            </p>
                        </div>

                        <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-semibold text-zinc-600">
                            Read Only
                        </span>
                    </div>

                    {/* SEARCH AND FILTERS */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 p-4">

                        <div className="relative min-w-[220px] flex-1">
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                            />

                            <input
                                type="text"
                                aria-label="Search activities"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                placeholder="Search user or activity..."
                                className={`${inputClass} w-full pl-9`}
                            />
                        </div>

                        {/* ACTION FILTER */}
                        <select
                            aria-label="Filter by action"
                            value={action}
                            onChange={(e) => {
                                setAction(e.target.value);
                                setPage(1);
                            }}
                            className={inputClass}
                        >
                            <option value="all">All Actions</option>
                            <option value="login">Login</option>
                            <option value="logout">Logout</option>
                            <option value="create">Create</option>
                            <option value="update">Update</option>
                            <option value="delete">Delete</option>
                        </select>

                        {/* ROLE FILTER */}
                        <select
                            aria-label="Filter by role"
                            value={role}
                            onChange={(e) => {
                                setRole(e.target.value);
                                setPage(1);
                            }}
                            className={inputClass}
                        >
                            <option value="all">All Roles</option>

                            {Object.entries(roleLabels).map(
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

                        {/* MODULE FILTER */}
                        <select
                            aria-label="Filter by module"
                            value={module}
                            onChange={(e) => {
                                setModule(e.target.value);
                                setPage(1);
                            }}
                            className={inputClass}
                        >
                            <option value="all">All Modules</option>

                            {modules.map((item) => (
                                <option key={item} value={item}>
                                    {item}
                                </option>
                            ))}
                        </select>

                        {hasFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-700"
                            >
                                <X size={13} />
                                Clear Filters
                            </button>
                        )}
                    </div>

                    {/* TABLE */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">

                            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                                <tr>
                                    {[
                                        'Date & Time',
                                        'Performed By',
                                        'Role',
                                        'Action',
                                        'Module',
                                        'Description',
                                        'IP Address',
                                    ].map((heading) => (
                                        <th
                                            key={heading}
                                            className="whitespace-nowrap px-4 py-3 font-semibold"
                                        >
                                            {heading}
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-zinc-100">

                                {visibleLogs.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-16 text-center"
                                        >
                                            <History
                                                size={32}
                                                className="mx-auto mb-3 text-zinc-300"
                                            />

                                            <p className="text-sm font-medium text-zinc-600">
                                                No activity records found
                                            </p>

                                            <p className="mt-1 text-xs text-zinc-400">
                                                {hasFilters
                                                    ? 'Try changing your search or filters.'
                                                    : 'Recorded system events will appear here.'}
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    visibleLogs.map((log) => (
                                        <tr
                                            key={log.id}
                                            className="transition hover:bg-zinc-50"
                                        >
                                            {/* DATE AND TIME */}
                                            <td className="whitespace-nowrap px-4 py-3">
                                                <p className="font-medium">
                                                    {formatDate(log.created_at)}
                                                </p>

                                                <p className="mt-0.5 text-[11px] text-zinc-500">
                                                    {formatTime(log.created_at)}
                                                </p>
                                            </td>

                                            {/* USER */}
                                            <td className="whitespace-nowrap px-4 py-3">
                                                <p className="font-semibold">
                                                    {log.user_name ?? 'System'}
                                                </p>

                                                <p className="mt-0.5 text-[11px] text-zinc-500">
                                                    {log.username
                                                        ? `@${log.username}`
                                                        : '—'}
                                                </p>
                                            </td>

                                            {/* ROLE */}
                                            <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                                                {roleLabels[log.role ?? '']
                                                    ?? log.role
                                                    ?? '—'}
                                            </td>

                                            {/* ACTION */}
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded border px-2 py-1 text-[10px] font-semibold uppercase ${
                                                        actionStyles[log.action]
                                                        ?? 'border-zinc-200 bg-zinc-50 text-zinc-600'
                                                    }`}
                                                >
                                                    {log.action}
                                                </span>
                                            </td>

                                            {/* MODULE */}
                                            <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                                                {log.module}
                                            </td>

                                            {/* DESCRIPTION */}
                                            <td className="min-w-[250px] px-4 py-3 leading-relaxed text-zinc-600">
                                                {log.description}
                                            </td>

                                            {/* IP ADDRESS */}
                                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-zinc-500">
                                                {log.ip_address ?? '—'}
                                            </td>
                                        </tr>
                                    ))
                                )}

                            </tbody>
                        </table>
                    </div>

                    {/* PAGINATION */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3">

                        <p className="text-xs text-zinc-500">
                            Showing{' '}
                            {filteredLogs.length
                                ? startIndex + 1
                                : 0}
                            {' – '}
                            {Math.min(
                                startIndex + pageSize,
                                filteredLogs.length,
                            )}
                            {' of '}
                            {filteredLogs.length} records
                        </p>

                        <div className="flex items-center gap-2">

                            <button
                                type="button"
                                aria-label="Previous page"
                                disabled={currentPage === 1}
                                onClick={() =>
                                    setPage(currentPage - 1)
                                }
                                className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronLeft size={14} />
                                Previous
                            </button>

                            <span className="px-2 text-xs text-zinc-500">
                                {currentPage} / {totalPages}
                            </span>

                            <button
                                type="button"
                                aria-label="Next page"
                                disabled={currentPage >= totalPages}
                                onClick={() =>
                                    setPage(currentPage + 1)
                                }
                                className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Next
                                <ChevronRight size={14} />
                            </button>

                        </div>
                    </div>
                </section>

                {/* AUDIT INFORMATION */}
                <div className="mt-4 flex items-start gap-2 text-[11px] text-zinc-500">
                    <History size={14} className="shrink-0" />

                    <p>
                        Activity records are read-only and cannot be
                        modified or deleted through this interface.
                        Displaying up to the latest 500 records.
                        All displayed timestamps use Philippine time.
                    </p>
                </div>

                {/* FOOTER */}
                <footer className="mt-6 text-xs text-zinc-400">
                    &copy; {new Date().getFullYear()} Motolite Energy Solutions
                    &bull; System Administration
                </footer>

            </div>
        </>
    );
}
