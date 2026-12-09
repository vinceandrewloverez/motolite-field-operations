import { Head, Link, usePage } from '@inertiajs/react';
import {
    Activity,
    Plus,
    ShieldCheck,
    Users,
} from 'lucide-react';


type RecentUser = {
    id: number;
    name: string;
    username: string;
    role: string;
    created_at: string;
};

type DashboardProps = {
    auth: {
        user: {
            id: number;
            name: string;
            username: string;
            role: string;
        };
    };
    stats?: {
        totalUsers: number;
        activeSessions: number;
        totalRoles: number;
    };
    roleCounts?: Record<string, number>;
    recentUsers?: RecentUser[];
};

const roleMatrix = [
    { key: 'system_admin', name: 'System Admin', fieldOperations: false, warehouse: false },
    { key: 'designer', name: 'Designer', fieldOperations: true, warehouse: true },
    { key: 'project_planner', name: 'Planner / Manager', fieldOperations: true, warehouse: true },
    { key: 'foreman', name: 'Foreman / Leadman', fieldOperations: true, warehouse: false },
    { key: 'worker', name: 'Worker', fieldOperations: true, warehouse: false },
    { key: 'warehouseman', name: 'Warehouseman', fieldOperations: false, warehouse: true },
];

export default function AdminDashboard() {
    const { auth, stats, roleCounts = {}, recentUsers = [] } =
        usePage<DashboardProps>().props;

    const kpis = [
        {
            title: 'Total Users',
            value: stats?.totalUsers ?? '—',
            meta: 'Registered accounts',
            icon: Users,
        },
        {
            title: 'Active Sessions',
            value: stats?.activeSessions ?? '—',
            meta: 'Recent sessions',
            icon: Activity,
        },
        {
            title: 'Configured Roles',
            value: stats?.totalRoles ?? roleMatrix.length,
            meta: 'RBAC access tiers',
            icon: ShieldCheck,
        },
    ];

    return (
        <>
            <Head title="System Administration" />

            <div className="min-h-full bg-zinc-100 p-4 text-zinc-900 md:p-6">
                {/* Header */}
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                            Administration
                        </p>
                        <h1 className="mt-0.5 text-xl font-bold tracking-tight text-zinc-900">
                            System Overview
                        </h1>
                        <p className="mt-0.5 text-xs text-zinc-500">
                            Signed in as {auth.user.name} (@{auth.user.username})
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/admin/users"
                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                        >
                            <Users size={14} />
                            Manage Users
                        </Link>
                        <Link
                            href="/admin/users/create"
                            className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-800"
                        >
                            <Plus size={14} />
                            Add User
                        </Link>
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {kpis.map((item) => (
                        <div
                            key={item.title}
                            className="rounded-lg border border-zinc-200 bg-white p-4"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-zinc-500">
                                    {item.title}
                                </span>
                                <item.icon size={16} className="text-zinc-400" />
                            </div>
                            <div className="mt-2 flex items-baseline justify-between">
                                <span className="text-2xl font-bold tracking-tight text-zinc-900">
                                    {item.value}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                    {item.meta}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Main Split: Recent Users + Role Access Matrix */}
                <div className="grid gap-4 lg:grid-cols-12">
                    {/* Recent Users (7 cols) */}
                    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white lg:col-span-7">
                        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold text-zinc-900">
                                    System Users
                                </h2>
                                <p className="text-xs text-zinc-500">
                                    Latest accounts in the database
                                </p>
                            </div>
                            <Link
                                href="/admin/users"
                                className="text-xs font-medium text-red-700 hover:underline"
                            >
                                View all ({stats?.totalUsers ?? '—'})
                            </Link>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">User</th>
                                        <th className="px-4 py-2.5 font-medium">Role</th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Added
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100">
                                    {recentUsers.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={3}
                                                className="px-4 py-8 text-center text-zinc-400"
                                            >
                                                No user records available.
                                            </td>
                                        </tr>
                                    ) : (
                                        recentUsers.map((user) => (
                                            <tr
                                                key={user.id}
                                                className="hover:bg-zinc-50/80"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-zinc-900">
                                                        {user.name}
                                                    </div>
                                                    <div className="text-[11px] text-zinc-400">
                                                        @{user.username}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <span className="inline-flex rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium capitalize text-zinc-700">
                                                        {roleMatrix.find((role) => role.key === user.role)?.name ?? user.role.replaceAll('_', ' ')}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-zinc-500">
                                                    {new Date(
                                                        user.created_at,
                                                    ).toLocaleDateString()}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Role Distribution & Permissions (5 cols) */}
                    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white lg:col-span-5">
                        <div className="border-b border-zinc-200 px-4 py-3">
                            <h2 className="text-sm font-semibold text-zinc-900">
                                Role Distribution & Access
                            </h2>
                            <p className="text-xs text-zinc-500">
                                User counts and module permissions
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">Role</th>
                                        <th className="px-4 py-2.5 text-center font-medium">
                                            Users
                                        </th>
                                        <th className="px-4 py-2.5 text-center font-medium">
                                            Field
                                        </th>
                                        <th className="px-4 py-2.5 text-center font-medium">
                                            Whse
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100">
                                    {roleMatrix.map((role) => (
                                        <tr
                                            key={role.key}
                                            className="hover:bg-zinc-50/80"
                                        >
                                            <td className="px-4 py-2.5 font-medium text-zinc-800">
                                                {role.name}
                                            </td>
                                            <td className="px-4 py-2.5 text-center font-semibold text-zinc-700">
                                                {roleCounts[role.key] ??
                                                    roleCounts[role.name] ??
                                                    '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-center">
                                                <AccessDot allowed={role.fieldOperations} />
                                            </td>
                                            <td className="px-4 py-2.5 text-center">
                                                <AccessDot allowed={role.warehouse} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}

function AccessDot({ allowed }: { allowed: boolean }) {
    return (
        <span
            className={`inline-block h-2 w-2 rounded-full ${
                allowed ? 'bg-emerald-600' : 'bg-zinc-300'
            }`}
            title={allowed ? 'Allowed' : 'Restricted'}
        />
    );
}