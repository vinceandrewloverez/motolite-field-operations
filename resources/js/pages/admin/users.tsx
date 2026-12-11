
import { Head, useForm, usePage, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    Users,
    ShieldCheck,
    UserCog,
    Plus,
    Eye,
    EyeOff,
    Copy,
    RefreshCw,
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

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageContainer } from '@/components/shared/page-container';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { SectionCard } from '@/components/shared/section-card';
import { DataTable, type DataTableColumn } from '@/components/shared/data-table';
import { TableToolbar } from '@/components/shared/table-toolbar';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Input } from '@/components/ui/input';

type User = {
    id: number;
    first_name: string | null;
    last_name: string | null;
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
    first_name: string;
    last_name: string;
    name: string;
    username: string;
    email: string;
    role: string;
    password: string;
    password_confirmation: string;
};

type Mode = 'create' | 'view' | 'edit' | 'delete' | null;

const emptyForm: FormData = {
    first_name: '',
    last_name: '',
    name: '',
    username: '',
    email: '',
    role: '',
    password: '',
    password_confirmation: '',
};

const inputClass =
    'h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60';

function generateTemporaryPassword(): string {
    const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%'];
    const alphabet = groups.join('');
    function randomIndex(max: number): number {
        const buffer = new Uint32Array(1);
        const limit = Math.floor(0x100000000 / max) * max;
        do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
        return buffer[0] % max;
    }
    const chars = groups.map(group => group[randomIndex(group.length)]);
    while (chars.length < 16) chars.push(alphabet[randomIndex(alphabet.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
        const j = randomIndex(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

export default function AdminUsers() {
    const { auth, users = [], roles = [] } =
        usePage<PageProps>().props;


    const [showPassword, setShowPassword] = useState(false);
    const [copyMessage, setCopyMessage] = useState('');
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

    function updateName(first: string, last: string) {
        const capitalize = (value: string) =>
            value.replace(/(^|[\s-])\p{L}/gu, (match) => match.toUpperCase());

        first = capitalize(first);
        last = capitalize(last);


        const name = [first.trim(), last.trim()].filter(Boolean).join(' ');
        const slug = (value: string) => value.trim().toLowerCase()
            .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '').trim();
        const base = [slug(first), slug(last)].filter(Boolean).join('.').slice(0, 50);
        const taken = new Set(users.map((user) => user.username?.toLowerCase()));
        let username = base;
        let suffix = 2;
        while (username && taken.has(username)) {
            const ending = String(suffix++);
            username = base.slice(0, 50 - ending.length) + ending;
        }
        form.setData((previous) => ({ ...previous, first_name: first, last_name: last, name, username: mode === 'create' ? username : previous.username }));
        form.clearErrors('first_name', 'last_name', 'name');
        if (mode === 'create') form.clearErrors('username');
    }

    function openCreate() {
        const password = generateTemporaryPassword();
        setCopyMessage('');
        setShowPassword(true);
        form.clearErrors();
        form.setData({ ...emptyForm, password, password_confirmation: password });
        setSelectedUser(null);
        setMode('create');
    }

    function openUser(
        user: User,
        nextMode: 'view' | 'edit' | 'delete',
    ) {
        setShowPassword(false);
        setCopyMessage('');
        form.clearErrors();
        setDeleteError('');
        setSelectedUser(user);

        form.setData({
            first_name: user.first_name ?? '',
            last_name: user.last_name ?? '',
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
        setShowPassword(false);
        setMode(null);
        setSelectedUser(null);
        form.clearErrors();
        form.reset();
        setDeleteError('');
    }

    function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (form.processing || isView) return;
        if (!form.data.first_name.trim() || !form.data.last_name.trim()) {
            if (!form.data.first_name.trim()) form.setError('first_name', 'First name is required.');
            if (!form.data.last_name.trim()) form.setError('last_name', 'Last name is required.');
            return;
        }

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

    const columns: DataTableColumn<User>[] = [
        {
            key: 'employee', header: 'Employee',
            cell: (user) => (
                <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground">{getInitials(user.name)}</div>
                    <div>
                        <p className="font-semibold">{user.name}{user.id === auth.user.id && <span className="ml-2 text-[10px] text-red-700 dark:text-red-400">You</span>}</p>
                        <p className="text-[11px] text-muted-foreground">{user.email}</p>
                    </div>
                </div>
            ),
        },
        { key: 'username', header: 'Username', cell: (user) => user.username ? `@${user.username}` : 'Not assigned' },
        { key: 'role', header: 'Role', cell: (user) => <Badge variant="outline" className="bg-muted/50 text-[11px]">{roleLabels[user.role] ?? user.role}</Badge> },
        { key: 'created', header: 'Date Created', className: 'whitespace-nowrap text-muted-foreground', cell: (user) => formatDate(user.created_at) },
        {
            key: 'actions', header: 'Actions', headerClassName: 'text-right',
            cell: (user) => (
                <div className="flex justify-end gap-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={`View ${user.name}`} title="View user" onClick={() => openUser(user, 'view')}><Eye /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${user.name}`} title="Edit user" onClick={() => openUser(user, 'edit')}><Pencil /></Button>
                    <Button type="button" variant="ghost" size="icon" className="text-red-700 dark:text-red-400" aria-label={`Delete ${user.name}`} title="Delete user" disabled={user.id === auth.user.id} onClick={() => openUser(user, 'delete')}><Trash2 /></Button>
                </div>
            ),
        },
    ];

    return (
        <>
            <Head title="User Management" />
            <PageContainer>
                <PageHeader eyebrow="Administration" title="User Management" description="Manage employee accounts and assigned roles." actions={<Button type="button" onClick={openCreate}><Plus /> Add User</Button>} />
                {notice && (
                    <div role="status" className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400">
                        {notice}<Button type="button" variant="ghost" size="icon" aria-label="Dismiss notification" onClick={() => setNotice('')}><X /></Button>
                    </div>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                    {statistics.map((stat) => <StatCard key={stat.title} title={stat.title} value={stat.value} icon={stat.icon} />)}
                </div>
                <SectionCard title="User Directory" description="Registered employee accounts." noPadding>
                    <TableToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search name, username, or email..." filters={
                        <>
                            <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground">
                                <option value="all">All Roles</option>
                                {roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                            </select>
                            {(search || roleFilter !== 'all') && <Button type="button" variant="ghost" size="sm" onClick={() => { setSearch(''); setRoleFilter('all'); }}>Clear filters</Button>}
                        </>
                    } />
                    <DataTable columns={columns} data={filteredUsers} rowKey={(user) => user.id} emptyMessage="No users found" emptyDescription="Try adjusting your search or filters." />
                    <div className="border-t border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">Showing {filteredUsers.length} of {users.length} users</div>
                </SectionCard>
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
                    <DialogContent className="max-h-[90vh] overflow-y-auto bg-background text-foreground sm:max-w-lg">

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

{mode === 'edit' && selectedUser && (!selectedUser.first_name || !selectedUser.last_name) && (
    <p className="text-xs text-muted-foreground sm:col-span-2">
        Existing full name: {selectedUser.name}. Please enter the correct first and last names before saving.
    </p>
)}
<div className="space-y-1.5">
    <label htmlFor="first_name" className="text-xs font-semibold">First Name *</label>
    <Input id="first_name" value={form.data.first_name} onChange={(e) => updateName(e.target.value, form.data.last_name)} required={!isView} maxLength={125} disabled={isView || form.processing} placeholder="Juan" className={inputClass} />
    <FieldError message={form.errors.first_name} />
</div>
<div className="space-y-1.5">
    <label htmlFor="last_name" className="text-xs font-semibold">Last Name *</label>
    <Input id="last_name" value={form.data.last_name} onChange={(e) => updateName(form.data.first_name, e.target.value)} required={!isView} maxLength={125} disabled={isView || form.processing} placeholder="Dela Cruz" className={inputClass} />
    <FieldError message={form.errors.last_name} />
</div>
<div className="space-y-1.5 sm:col-span-2">
    <label htmlFor="name" className="text-xs font-semibold">Full Name (auto-generated)</label>
    <Input id="name" value={form.data.name} readOnly disabled={isView || form.processing} className={inputClass} />
</div>

{/* USERNAME */}
                                <div className="space-y-1.5">
                                    <label htmlFor="username" className="text-xs font-semibold">
                                        {mode === 'create' ? 'Username (auto-generated)' : 'Username *'}
                                    </label>

                                    <Input
                                        id="username"
                                        type="text"
                                        value={form.data.username}
                                        onChange={(e) =>
                                            form.setData(
                                                'username',
                                                e.target.value.toLowerCase(),
                                            )
                                        }
                                        disabled={isView || form.processing}
                                        required
                                        maxLength={50}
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
                                        disabled={isView || isSelf || form.processing}
                                        required
                                        className={inputClass}
                                    >
                                        <option value="" disabled>Select a role</option>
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

                                    <Input
                                        id="email"
                                        type="email"
                                        value={form.data.email}
                                        onChange={(e) =>
                                            form.setData('email', e.target.value)
                                        }
                                        disabled={isView || form.processing}
                                        required
                                        placeholder="employee@motolite.com"
                                        className={inputClass}
                                    />

                                    <FieldError message={form.errors.email} />
                                </div>

                                {/* ACCOUNT CREDENTIALS */}
                                {!isView && (
                                    <div className="space-y-2 border-t border-border pt-4 sm:col-span-2">
                                        <h3 className="text-sm font-semibold">Account Credentials</h3>
                                        <label htmlFor="password" className="text-xs font-semibold">
                                            {mode === 'create' ? 'Temporary Password *' : 'New Temporary Password (optional)'}
                                        </label>
                                        <div className="relative">
                                            <Input
                                                id="password"
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete="new-password"
                                                value={form.data.password}
                                                readOnly
                                                required={mode === 'create'}
                                                disabled={form.processing}
                                                minLength={8}
                                                placeholder="Generate a temporary password"
                                                className={`${inputClass} pr-10`}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="absolute right-0 top-0 h-full"
                                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                aria-pressed={showPassword}
                                                onClick={() => setShowPassword((previous) => !previous)}
                                            >
                                                {showPassword ? <EyeOff /> : <Eye />}
                                            </Button>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <Button type="button" variant="outline" size="sm" disabled={form.processing} onClick={() => {
                                                const password = generateTemporaryPassword();
                                                form.setData(previous => ({ ...previous, password, password_confirmation: password }));
                                                setCopyMessage('');
                                                setShowPassword(true);
                                            }}><RefreshCw /> {form.data.password ? 'Regenerate' : 'Generate password'}</Button>
                                            <Button type="button" variant="outline" size="sm" disabled={!form.data.password || form.processing} onClick={async () => {
                                                try {
                                                    await navigator.clipboard.writeText(form.data.password);
                                                    setCopyMessage('Password copied.');
                                                } catch {
                                                    setCopyMessage('Clipboard unavailable. Reveal and copy the password manually.');
                                                }
                                            }}><Copy /> Copy</Button>
                                            {mode === 'edit' && form.data.password && <Button type="button" variant="ghost" size="sm" disabled={form.processing} onClick={() => {
                                                form.setData(previous => ({ ...previous, password: '', password_confirmation: '' }));
                                                setCopyMessage('');
                                            }}>Keep existing password</Button>}
                                        </div>
                                        {copyMessage && <p role="status" className="text-xs text-muted-foreground">{copyMessage}</p>}
                                        <FieldError message={form.errors.password} />
                                        <FieldError message={form.errors.password_confirmation} />
                                        <p className="text-xs text-muted-foreground">
                                            {mode === 'edit'
                                                ? 'Leave blank to retain the existing password.'
                                                : 'Copy this temporary password before creating the account and share it securely.'}
                                        </p>
                                        <p className="rounded-md border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
                                            Employees should change their password after signing in. Mandatory first-login password changes are not yet enforced.
                                        </p>
                                    </div>
                                )}

                                {isView && selectedUser && (
                                    <div className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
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
                            <div className="flex justify-end gap-2 border-t border-border pt-4">

                                <Button type="button" variant="outline" disabled={form.processing} onClick={closeDialog}>
                                    {isView ? 'Close' : 'Cancel'}
                                </Button>
                                {!isView && (
                                    <Button type="submit" loading={form.processing}>
                                        {mode === 'create' ? 'Create User' : 'Save Changes'}
                                    </Button>
                                )}
                            </div>
                        </form>
                    </DialogContent>
                </Dialog>

                <ConfirmDialog open={mode === 'delete'} onOpenChange={(open) => { if (!open) closeDialog(); }} title="Delete User" description="Permanently remove this employee account. This action cannot be undone." confirmLabel="Delete User" variant="destructive" processing={deleting} onConfirm={handleDelete}>
                    <div className="rounded-md border border-border bg-muted/40 p-3">
                        <p className="text-sm font-semibold">{selectedUser?.name}</p>
                        <p className="text-xs text-muted-foreground">@{selectedUser?.username}</p>
                    </div>
                    <FieldError message={deleteError} />
                </ConfirmDialog>
                <footer className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} Motolite Energy Solutions &bull; System Administration</footer>
            </PageContainer>
        </>
    );
}

function FieldError({ message }: { message?: string }) {
    if (!message) return null;
    return <p className="mt-1 text-[11px] text-red-700 dark:text-red-400">{message}</p>;
}
