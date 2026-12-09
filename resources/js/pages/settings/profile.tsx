import { Form, Head, Link, usePage } from '@inertiajs/react';
import { UserRound, Mail, ShieldCheck, Save, CircleAlert } from 'lucide-react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import { send } from '@/routes/verification';
import type { Auth } from '@/types';

type PageProps = { auth: Auth };

export default function Profile({ mustVerifyEmail, status }: {
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth } = usePage<PageProps>().props;
    const user = auth.user;
    const initials = user.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    const verified = Boolean(user.email_verified_at);

    return (
        <>
            <Head title="My Account" />
            <div className="w-full space-y-6">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#C81020] dark:text-red-400">Account settings</p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight">My Account</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Manage your personal information and account details.</p>
                </div>

                <section className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5 text-card-foreground">
                    <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#C81020] text-xl font-semibold text-white">{initials}</div>
                    <div className="min-w-0 flex-1">
                        <h2 className="break-words text-lg font-semibold">{user.name}</h2>
                        <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                    </div>
                    {mustVerifyEmail && (
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${verified ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'}`}>
                            {verified ? <ShieldCheck className="size-4" /> : <CircleAlert className="size-4" />}
                            {verified ? 'Verified email' : 'Unverified email'}
                        </span>
                    )}
                </section>

                <section className="overflow-hidden rounded-2xl border bg-card text-card-foreground">
                    <div className="flex items-center gap-3 border-b p-5">
                        <div className="flex size-10 items-center justify-center rounded-xl bg-red-500/10 text-[#C81020] dark:text-red-400"><UserRound className="size-5" /></div>
                        <div><h2 className="font-semibold">Personal information</h2><p className="text-sm text-muted-foreground">Update your name and email address.</p></div>
                    </div>
                    <Form {...ProfileController.update.form()} options={{ preserveScroll: true }} className="space-y-5 p-5">
                        {({ processing, errors, recentlySuccessful }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="name">Full name</Label>
                                    <Input id="name" name="name" defaultValue={user.name} required autoComplete="name" placeholder="Full name" className="h-11 rounded-xl" />
                                    <InputError message={errors.name} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="email">Email address</Label>
                                    <div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="email" name="email" type="email" defaultValue={user.email} required autoComplete="email" placeholder="Email address" className="h-11 rounded-xl pl-10" /></div>
                                    <InputError message={errors.email} />
                                </div>
                                {mustVerifyEmail && !verified && (
                                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
                                        <p>Your email address is unverified.</p>
                                        <Link href={send()} as="button" className="mt-1 font-medium text-[#C81020] underline underline-offset-4 dark:text-red-400">Resend verification email</Link>
                                        {status === 'verification-link-sent' && <p className="mt-2 text-emerald-700 dark:text-emerald-400">A new verification link has been sent.</p>}
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                                    <Button type="submit" disabled={processing} data-test="update-profile-button" className="rounded-full bg-[#C81020] px-5 text-white hover:bg-[#a80d1b]"><Save className="size-4" />{processing ? 'Saving...' : 'Save changes'}</Button>
                                    {recentlySuccessful && <span role="status" className="text-sm text-emerald-700 dark:text-emerald-400">Changes saved.</span>}
                                </div>
                            </>
                        )}
                    </Form>
                </section>
            </div>
        </>
    );
}

Profile.layout = { breadcrumbs: [{ title: 'My Account', href: edit() }] };
