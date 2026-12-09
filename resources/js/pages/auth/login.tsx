import { Head, useForm } from '@inertiajs/react';
import { type FormEvent, type ReactNode } from 'react';
import InputError from '@/components/input-error';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
/* @chisel-registration */
import { register } from '@/routes';
/* @end-chisel-registration */
import { store } from '@/routes/login';
/* @chisel-passkeys */
import PasskeyVerify from '@/components/passkey-verify';
/* @end-chisel-passkeys */

type Props = {
    status?: string;
};

export default function Login({ status }: Props) {
const { data, setData, post, processing, errors, reset } = useForm({
    username: '',
    password: 'local-dev-placeholder',
    remember: false,
});

    function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        post(store.url(), {
            onSuccess: () => reset('password'),
        });
    }

    return (
        <>
            <Head title="Log in" />

            <div className="fixed inset-0 z-50 flex min-h-screen w-screen flex-col overflow-y-auto bg-[#F0F1F3] font-sans text-[#1F2937] antialiased">
                {/* Top ERP System Bar */}
                <header className="flex h-12 w-full shrink-0 items-center justify-between border-b border-gray-300 bg-white px-6">
                    <div className="flex items-center gap-3">
                        <div
                            className="grid grid-cols-3 gap-0.5 text-red-700"
                            aria-hidden="true"
                        >
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                            <span className="h-1 w-1 rounded-[1px] bg-current" />
                        </div>
                        <span className="text-sm font-extrabold tracking-tight text-red-700">
                            MOTOLITE
                        </span>
                        <span className="text-gray-300">/</span>
                        <span className="text-xs font-semibold text-gray-600">
                            Field Operations ERP
                        </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-500">
                        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                        <span className="font-mono text-[11px]">prod-mes-01</span>
                    </div>
                </header>

                {/* Main Split ERP Container */}
                <main className="flex w-full flex-1 items-center justify-center p-4 sm:p-8">
                    <div className="grid w-full max-w-[820px] overflow-hidden rounded-md border border-gray-300 bg-white shadow-sm md:grid-cols-12">
                        {/* Left Column: ERP Context & Database Instance */}
                        <div className="flex flex-col justify-between border-b border-gray-200 bg-[#FAFAFB] p-7 md:col-span-5 md:border-r md:border-b-0">
                            <div>
                                <div className="inline-flex items-center rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold tracking-wide text-red-700 uppercase">
                                    Enterprise Portal
                                </div>

                                <h1 className="mt-4 text-xl font-bold tracking-tight text-gray-900">
                                    Motolite Energy Solutions
                                </h1>
                                <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                                    Centralized field dispatch, service reporting,
                                    project scheduling, and material validation.
                                </p>

                                <div className="mt-6">
                                    <span className="mb-1 block text-[11px] font-bold tracking-wider text-gray-500 uppercase">
                                        Database Instance
                                    </span>
                                    <div className="flex items-center justify-between rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-xs">
                                        <span className="font-mono font-medium text-gray-800">
                                            mes_fieldops_prod
                                        </span>
                                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
                                            v2026.1
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-8 border-t border-gray-200 pt-4 text-[11px] text-gray-500">
                                <p className="font-semibold text-gray-700">
                                    Restricted Access
                                </p>
                                <p className="mt-0.5">
                                    All session activity is logged for operational
                                    compliance.
                                </p>
                            </div>
                        </div>

                        {/* Right Column: Authentication Form */}
                        <div className="p-7 sm:p-9 md:col-span-7">
                            <div className="mb-6">
                                <h2 className="text-lg font-bold text-gray-900">
                                    Sign in to Workspace
                                </h2>
                                <p className="mt-0.5 text-xs text-gray-500">
                                    Local development only. Enter your username to continue.
                                </p>
                            </div>

                            {status && (
                                <div className="mb-4 rounded-[4px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                                    {status}
                                </div>
                            )}

                            {/* @chisel-passkeys */}
                            <div className="mb-4">
                                <PasskeyVerify />
                            </div>
                            {/* @end-chisel-passkeys */}

                            <form
                                onSubmit={handleSubmit}
                                className="flex flex-col gap-4"
                            >
                                <div className="grid gap-4">
                                    <div className="grid gap-1.5">
                                        <Label
                                            htmlFor="username"
                                            className="text-xs font-bold text-gray-700"
                                        >
                                            Username
                                        </Label>
                                        <Input
                                            id="username"
                                            type="text"
                                            name="username"
                                            value={data.username}
                                            onChange={(e) =>
                                                setData('username', e.target.value)
                                            }
                                            required
                                            autoFocus
                                            tabIndex={1}
                                            autoComplete="username"
                                            placeholder="e.g. john.delacruz"
                                            className="h-9 rounded-[4px] border-gray-300 bg-white text-sm focus-visible:border-red-700 focus-visible:ring-red-700/20"
                                        />
                                        <InputError message={errors.username} />
                                    </div>

                                    <div className="flex items-center space-x-2.5 pt-0.5">
                                        <Checkbox
                                            id="remember"
                                            name="remember"
                                            checked={data.remember}
                                            onCheckedChange={(checked) =>
                                                setData(
                                                    'remember',
                                                    checked === true,
                                                )
                                            }
                                            tabIndex={3}
                                            className="rounded-[3px] border-gray-300 data-[state=checked]:border-red-700 data-[state=checked]:bg-red-700"
                                        />
                                        <Label
                                            htmlFor="remember"
                                            className="cursor-pointer text-xs font-medium text-gray-700"
                                        >
                                            Keep me logged in
                                        </Label>
                                    </div>

                                    <Button
                                        type="submit"
                                        className="mt-2 h-9 w-full rounded-[4px] bg-red-700 text-sm font-semibold text-white hover:bg-red-800 active:bg-red-900"
                                        tabIndex={4}
                                        disabled={processing}
                                        data-test="login-button"
                                    >
                                        {processing && <Spinner />}
                                        Log in
                                    </Button>
                                </div>

                                {/* @chisel-registration */}
                                <div className="border-t border-gray-100 pt-4 text-center text-xs text-gray-500">
                                    Don&apos;t have an account?{' '}
                                    <TextLink
                                        href={register()}
                                        tabIndex={5}
                                        className="font-semibold text-red-700 hover:text-red-800"
                                    >
                                        Sign up
                                    </TextLink>
                                </div>
                                {/* @end-chisel-registration */}
                            </form>
                        </div>
                    </div>
                </main>

                {/* Minimal Bottom Status Bar */}
                <footer className="w-full shrink-0 border-t border-gray-300 bg-white px-6 py-2.5 text-center text-[11px] text-gray-500">
                    &copy; {new Date().getFullYear()} Motolite Energy Solutions
                    &bull; Field Operations Management System
                </footer>
            </div>
        </>
    );
}

Login.layout = (page: ReactNode) => page;