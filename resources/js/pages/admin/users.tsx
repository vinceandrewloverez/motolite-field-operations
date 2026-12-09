
import { Head, useForm, usePage, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    Users,
    ShieldCheck,
    UserCog,
    Search,
    Plus,
    Eye,
    Pencil,
    Trash2,
    X,
} from 'lucide-react';

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';

type User = {
    id: number;
    name: string;
    username: string | null;
    email: string;
    role: string;
    created_at: string;
    updated_at: string;
};

type Role = {
    value: string;
    label: string;
};

type PageProps = {
    auth: {
        user: User;
    };
    users: User[];
    roles: Role[];
};

type FormData = {
    name: string;
    username: string;
    email: string;
    role: string;
    password: string;
    password_confirmation: string;
};

type Mode = 'create' | 'view' | 'edit' | 'delete' | null;

const emptyForm: FormData = {
    name: '',
    username: '',
    email: '',
    role: 'worker',
    password: '',
    password_confirmation: '',
};

const inputClass =
    'h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-xs text-zinc-900 outline-none focus:border-red-700 focus:ring-2 focus:ring-red-100 disabled:bg-zinc-100';

export default function AdminUsers() {
    const { auth, users = [], roles = [] } =
        usePage<PageProps>().props;

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [mode, setMode] = useState<Mode>(null);
    const [selectedUser, setSelectedUser] =
        useState<User | null>(null);

    const [notice, setNotice] = useState('');
    const [deleteError, setDeleteError] = useState('');
    const [deleting, setDeleting] = useState(false);

    const form = useForm<FormData>({ ...emptyForm });

    const roleLabels = Object.fromEntries(
        roles.map((role) => [role.value, role.label]),
    );

    const filteredUsers = users.filter((user) => {
        const query = search.toLowerCase().trim();

        const matchesSearch = [
            user.name,
            user.username ?? '',
            user.email,
        ].some((value) =>
            value.toLowerCase().includes(query),
        );

        const matchesRole =
            roleFilter === 'all' ||
            user.role === roleFilter;

        return matchesSearch && matchesRole;
    });

    const statistics = [
        {
            title: 'Total Users',
            value: users.length,
            icon: Users,
        },
        {
            title: 'Configured Roles',
            value: roles.length,
            icon: ShieldCheck,
        },
        {
            title: 'Administrators',
            value: users.filter(
                (user) => user.role === 'system_admin',
            ).length,
            icon: UserCog,
        },
    ];

    function openCreate() {
        form.clearErrors();
        form.setData({ ...emptyForm });
        setSelectedUser(null);
        setMode('create');
    }

    function openUser(
        user: User,
        nextMode: 'view' | 'edit' | 'delete',
    ) {
        form.clearErrors();
        setDeleteError('');
        setSelectedUser(user);

        form.setData({
            name: user.name,
            username: user.username ?? '',
            email: user.email,
            role: user.role,
            password: '',
            password_confirmation: '',
        });

        setMode(nextMode);
    }

    function closeDialog() {
        setMode(null);
        setSelectedUser(null);
        form.clearErrors();
        form.reset();
        setDeleteError('');
    }

    function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (mode === 'create') {
            form.post('/admin/users', {
                preserveScroll: true,
                onSuccess: () => {
                    setNotice('User created successfully.');
                    closeDialog();
                },
            });
        }

        if (mode === 'edit' && selectedUser) {
            form.put(`/admin/users/${selectedUser.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setNotice('User updated successfully.');
                    closeDialog();
                },
            });
        }
    }

    function handleDelete() {
        if (!selectedUser || deleting) return;

        setDeleting(true);
        setDeleteError('');

        router.delete(`/admin/users/${selectedUser.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setNotice('User deleted successfully.');
                closeDialog();
            },
            onError: (errors) => {
                setDeleteError(
                    errors.delete ??
                    'Unable to delete this user.',
                );
            },
            onFinish: () => setDeleting(false),
        });
    }

    function getInitials(name: string) {
        return name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join('')
            .toUpperCase();
    }

    function formatDate(value: string) {
        return new Date(value).toLocaleDateString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    const isView = mode === 'view';

    const isSelf = selectedUser?.id === auth.user.id;

    return (
        <>
            <Head title="User Management" />

            <div className="min-h-full bg-zinc-100 p-4 text-zinc-900 md:p-6">

                {/* PAGE HEADER */}
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                            Administration
                        </p>

                        <h1 className="mt-0.5 text-xl font-bold">
                            User Management
                        </h1>

                        <p className="mt-1 text-xs text-zinc-500">
                            Manage employee accounts and assigned roles.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={openCreate}
                        className="inline-flex items-center gap-2 rounded-md bg-red-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-800"
                    >
                        <Plus size={15} />
                        Add User
                    </button>
                </div>

                {/* SUCCESS MESSAGE */}
                {notice && (
                    <div
                        role="status"
                        className="mb-4 flex items-center justify-between rounded-md border border-green-200 bg-green-50 px-4 py-3 text-xs text-green-700"
                    >
                        {notice}

                        <button
                            type="button"
                            aria-label="Dismiss notification"
                            onClick={() => setNotice('')}
                        >
                            <X size={15} />
                        </button>
                    </div>
                )}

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

                            <p className="mt-2 text-2xl font-bold">
                                {stat.value}
                            </p>
                        </div>
                    ))}
                </div>

                {/* USER DIRECTORY */}
                <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">

                    <div className="border-b border-zinc-200 px-4 py-4">
                        <h2 className="text-sm font-semibold">
                            User Directory
                        </h2>

                        <p className="mt-1 text-xs text-zinc-500">
                            Registered employee accounts.
                        </p>
                    </div>

                    {/* SEARCH AND FILTERS */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 p-4">

                        <div className="relative min-w-[200px] flex-1">
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                            />

                            <input
                                type="text"
                                aria-label="Search users"
                                value={search}
                                onChange={(e) =>
                                    setSearch(e.target.value)
                                }
                                placeholder="Search name, username, or email..."
                                className={`${inputClass} pl-9`}
                            />
                        </div>

                        <select
                            aria-label="Filter by role"
                            value={roleFilter}
                            onChange={(e) =>
                                setRoleFilter(e.target.value)
                            }
                            className="h-9 rounded-md border border-zinc-300 bg-white px-3 text-xs"
                        >
                            <option value="all">
                                All Roles
                            </option>

                            {roles.map((role) => (
                                <option
                                    key={role.value}
                                    value={role.value}
                                >
                                    {role.label}
                                </option>
                            ))}
                        </select>

                        {(search || roleFilter !== 'all') && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    setRoleFilter('all');
                                }}
                                className="text-xs text-zinc-500 hover:text-red-700"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>

                    {/* USERS TABLE */}
                    <div className="overflow-x-auto">
                        <table className="w-full whitespace-nowrap text-left text-xs">

                            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">
                                        Employee
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                        Username
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                        Role
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                        Date Created
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        Actions
                                    </th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-zinc-100">
                                {filteredUsers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-4 py-12 text-center text-zinc-500"
                                        >
                                            No users found.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredUsers.map((user) => (
                                        <tr
                                            key={user.id}
                                            className="hover:bg-zinc-50"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex size-9 items-center justify-center rounded-full bg-zinc-100 font-semibold text-zinc-600">
                                                        {getInitials(user.name)}
                                                    </div>

                                                    <div>
                                                        <p className="font-semibold">
                                                            {user.name}

                                                            {user.id === auth.user.id && (
                                                                <span className="ml-2 text-[10px] font-normal text-red-700">
                                                                    You
                                                                </span>
                                                            )}
                                                        </p>

                                                        <p className="mt-0.5 text-[11px] text-zinc-500">
                                                            {user.email}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 text-zinc-600">
                                                {user.username
                                                    ? `@${user.username}`
                                                    : 'Not assigned'}
                                            </td>

                                            <td className="px-4 py-3">
                                                <span
                                                    className={`rounded border px-2 py-1 text-[11px] font-medium ${
                                                        user.role === 'system_admin'
                                                            ? 'border-red-200 bg-red-50 text-red-700'
                                                            : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                                                    }`}
                                                >
                                                    {roleLabels[user.role] ??
                                                        user.role}
                                                </span>
                                            </td>

                                            <td className="px-4 py-3 text-zinc-500">
                                                {formatDate(user.created_at)}
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="flex justify-end gap-1">

                                                    <button
                                                        type="button"
                                                        title="View user"
                                                        aria-label={`View ${user.name}`}
                                                        onClick={() =>
                                                            openUser(user, 'view')
                                                        }
                                                        className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100"
                                                    >
                                                        <Eye size={15} />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        title="Edit user"
                                                        aria-label={`Edit ${user.name}`}
                                                        onClick={() =>
                                                            openUser(user, 'edit')
                                                        }
                                                        className="rounded-md p-2 text-blue-600 hover:bg-blue-50"
                                                    >
                                                        <Pencil size={15} />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        title="Delete user"
                                                        aria-label={`Delete ${user.name}`}
                                                        disabled={
                                                            user.id === auth.user.id
                                                        }
                                                        onClick={() =>
                                                            openUser(user, 'delete')
                                                        }
                                                        className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>

                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-500">
                        Showing {filteredUsers.length} of {users.length} users
                    </div>
                </section>

                {/* CREATE, VIEW, EDIT MODAL */}
                <Dialog
                    open={
                        mode === 'create' ||
                        mode === 'view' ||
                        mode === 'edit'
                    }
                    onOpenChange={(open) => {
                        if (!open && !form.processing) {
                            closeDialog();
                        }
                    }}
                >
                    <DialogContent className="max-h-[90vh] overflow-y-auto bg-white text-zinc-900 sm:max-w-lg">

                        <DialogHeader>
                            <DialogTitle>
                                {mode === 'create'
                                    ? 'Add New User'
                                    : mode === 'edit'
                                      ? 'Edit User'
                                      : 'User Details'}
                            </DialogTitle>

                            <DialogDescription>
                                Employee account information and system access.
                            </DialogDescription>
                        </DialogHeader>

                        <form
                            onSubmit={handleSubmit}
                            className="space-y-4"
                        >

                            <div className="grid gap-4 sm:grid-cols-2">

{/* NAME */}
<div className="space-y-1.5 sm:col-span-2">
    <label htmlFor="name" className="text-xs font-semibold">
        Full Name *
    </label>

    <input
        id="name"
        type="text"
        value={form.data.name}
        onChange={(e) =>
            form.setData(
                'name',
                e.target.value.replace(
                    /(^|\s)\p{L}/gu,
                    (char) => char.toUpperCase()
                )
            )
        }
        disabled={isView}
        required
        placeholder="Juan Dela Cruz"
        className={inputClass}
    />

    <FieldError message={form.errors.name} />
</div>

                                {/* USERNAME */}
                                <div className="space-y-1.5">
                                    <label htmlFor="username" className="text-xs font-semibold">
                                        Username *
                                    </label>

                                    <input
                                        id="username"
                                        type="text"
                                        value={form.data.username}
                                        onChange={(e) =>
                                            form.setData(
                                                'username',
                                                e.target.value.toLowerCase(),
                                            )
                                        }
                                        disabled={isView}
                                        required
                                        placeholder="juan.delacruz"
                                        className={inputClass}
                                    />

                                    <FieldError message={form.errors.username} />
                                </div>

                                {/* ROLE */}
                                <div className="space-y-1.5">
                                    <label htmlFor="role" className="text-xs font-semibold">
                                        Assigned Role *
                                    </label>

                                    <select
                                        id="role"
                                        value={form.data.role}
                                        onChange={(e) =>
                                            form.setData('role', e.target.value)
                                        }
                                        disabled={isView || isSelf}
                                        required
                                        className={inputClass}
                                    >
                                        {roles.map((role) => (
                                            <option
                                                key={role.value}
                                                value={role.value}
                                            >
                                                {role.label}
                                            </option>
                                        ))}
                                    </select>

                                    <FieldError message={form.errors.role} />
                                </div>

                                {/* EMAIL */}
                                <div className="space-y-1.5 sm:col-span-2">
                                    <label htmlFor="email" className="text-xs font-semibold">
                                        Email Address *
                                    </label>

                                    <input
                                        id="email"
                                        type="email"
                                        value={form.data.email}
                                        onChange={(e) =>
                                            form.setData('email', e.target.value)
                                        }
                                        disabled={isView}
                                        required
                                        placeholder="employee@motolite.com"
                                        className={inputClass}
                                    />

                                    <FieldError message={form.errors.email} />
                                </div>

                                {/* PASSWORD */}
                                {!isView && (
                                    <>
                                        <div className="space-y-1.5">
                                            <label htmlFor="password" className="text-xs font-semibold">
                                                {mode === 'edit'
                                                    ? 'New Password'
                                                    : 'Password *'}
                                            </label>

                                            <input
                                                id="password"
                                                type="password"
                                                autoComplete="new-password"
                                                value={form.data.password}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'password',
                                                        e.target.value,
                                                    )
                                                }
                                                required={mode === 'create'}
                                                minLength={8}
                                                placeholder="Minimum 8 characters"
                                                className={inputClass}
                                            />

                                            <FieldError message={form.errors.password} />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label htmlFor="password_confirmation" className="text-xs font-semibold">
                                                Confirm Password
                                            </label>

                                            <input
                                                id="password_confirmation"
                                                type="password"
                                                autoComplete="new-password"
                                                value={form.data.password_confirmation}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'password_confirmation',
                                                        e.target.value,
                                                    )
                                                }
                                                required={
                                                    mode === 'create' ||
                                                    !!form.data.password
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                    </>
                                )}

                                {mode === 'edit' && (
                                    <p className="text-[11px] text-zinc-500 sm:col-span-2">
                                        Leave the password fields blank to retain
                                        the existing password.
                                    </p>
                                )}

                                {isView && selectedUser && (
                                    <div className="space-y-1 text-xs text-zinc-500 sm:col-span-2">
                                        <p>
                                            Date created: {formatDate(selectedUser.created_at)}
                                        </p>

                                        <p>
                                            Last updated: {formatDate(selectedUser.updated_at)}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* FORM ACTIONS */}
                            <div className="flex justify-end gap-2 border-t border-zinc-200 pt-4">

                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={closeDialog}
                                    className="rounded-md border border-zinc-300 px-4 py-2 text-xs font-medium hover:bg-zinc-50"
                                >
                                    {isView ? 'Close' : 'Cancel'}
                                </button>

                                {!isView && (
                                    <button
                                        type="submit"
                                        disabled={form.processing}
                                        className="rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                                    >
                                        {form.processing
                                            ? 'Saving...'
                                            : mode === 'create'
                                              ? 'Create User'
                                              : 'Save Changes'}
                                    </button>
                                )}

                            </div>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* DELETE CONFIRMATION */}
                <Dialog
                    open={mode === 'delete'}
                    onOpenChange={(open) => {
                        if (!open && !deleting) closeDialog();
                    }}
                >
                    <DialogContent className="bg-white text-zinc-900 sm:max-w-md">

                        <DialogHeader>
                            <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-red-50 text-red-700">
                                <Trash2 size={21} />
                            </div>

                            <DialogTitle>
                                Delete User
                            </DialogTitle>

                            <DialogDescription>
                                Permanently remove this employee account.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
                            <p className="text-sm font-semibold">
                                {selectedUser?.name}
                            </p>

                            <p className="mt-1 text-xs text-zinc-500">
                                @{selectedUser?.username}
                            </p>
                        </div>

                        <p className="text-xs leading-relaxed text-zinc-600">
                            Are you sure you want to delete this user?
                            This action cannot be undone.
                        </p>

                        <FieldError message={deleteError} />

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={closeDialog}
                                disabled={deleting}
                                className="rounded-md border border-zinc-300 px-4 py-2 text-xs font-medium hover:bg-zinc-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={deleting}
                                className="rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                            >
                                {deleting ? 'Deleting...' : 'Delete User'}
                            </button>
                        </div>
                    </DialogContent>
                </Dialog>

                <footer className="mt-6 text-xs text-zinc-400">
                    &copy; {new Date().getFullYear()} Motolite Energy Solutions
                    &bull; System Administration
                </footer>

            </div>
        </>
    );
}

function FieldError({ message }: { message?: string }) {
    if (!message) return null;

    return (
        <p className="mt-1 text-[11px] text-red-600">
            {message}
        </p>
    );
}
