
import { Head, useForm } from '@inertiajs/react';
import { type FormEvent, type ReactNode } from 'react';
import { Sun, Moon } from 'lucide-react';

import InputError from '@/components/input-error';
import PasskeyVerify from '@/components/passkey-verify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useAppearance } from '@/hooks/use-appearance';
import { store } from '@/routes/login';

type Props = {
    status?: string;
};

export default function Login({ status }: Props) {
    const { appearance, updateAppearance } = useAppearance();

    const {
        data,
        setData,
        post,
        processing,
        errors,
        reset,
    } = useForm({
        username: '',
        password: 'local-dev-placeholder',
        remember: false,
    });

    function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (processing) return;

        post(store.url(), {
            onSuccess: () => reset('password'),
        });
    }

    return (
        <>
            <Head title="Log in" />

            <div
                className="
                    relative flex min-h-svh w-full flex-col
                    bg-[#eef0f5] text-foreground
                    antialiased transition-colors duration-200
                    dark:bg-[#111318]
                "
            >
                {/* APPEARANCE CONTROLS */}

                <header className="flex w-full shrink-0 justify-end px-4 pt-4 sm:px-6 sm:pt-6">
                    <div
                        role="group"
                        aria-label="Appearance"
                        className="
                            flex items-center gap-1 rounded-full
                            border border-border bg-card
                            p-1 shadow-sm
                        "
                    >
                        {(['light', 'dark'] as const).map((mode) => {
                            const Icon = mode === 'light' ? Sun : Moon;
                            const active = appearance === mode;

                            return (
                                <button
                                    key={mode}
                                    type="button"
                                    title={
                                        mode === 'light'
                                            ? 'Light mode'
                                            : 'Dark mode'
                                    }
                                    aria-label={`${mode} mode`}
                                    aria-pressed={active}
                                    onClick={() => updateAppearance(mode)}
                                    className={`
                                        flex size-8 shrink-0
                                        items-center justify-center
                                        rounded-full transition-colors
                                        focus-visible:outline-none
                                        focus-visible:ring-2
                                        focus-visible:ring-ring
                                        ${
                                            active
                                                ? 'bg-[#C81020] text-white'
                                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                        }
                                    `}
                                >
                                    <Icon className="size-4" />
                                </button>
                            );
                        })}
                    </div>
                </header>

                {/* MAIN AUTHENTICATION AREA */}

                <main
                    className="
                        flex min-w-0 flex-1 flex-col
                        items-center justify-center
                        px-4 py-8
                        sm:px-6 sm:py-10
                        lg:px-8
                    "
                >
                    {/* RESPONSIVE CARD WIDTH */}

                    <div
                        className="
                            w-full min-w-0
                            max-w-[440px]
                            sm:max-w-[480px]
                            lg:max-w-[560px]
                            2xl:max-w-[600px]
                        "
                    >
                        {/* LOGIN CARD */}

                        <section
                            className="
                                rounded-2xl border border-border
                                bg-card text-card-foreground
                                px-5 py-6
                                shadow-[0_12px_40px_rgba(0,0,0,0.06)]
                                sm:px-8 sm:py-8
                                lg:px-10 lg:py-9
                                dark:shadow-none
                            "
                        >
                            {/* COMPANY BRANDING */}

                            <div className="flex flex-col items-center">

                                <img
                                    src="/images/motolite-logo.png"
                                    alt="Motolite Energy Solutions"
                                    className="
                                        h-auto w-full
                                        max-w-[280px]
                                        object-contain
                                        sm:max-w-[340px]
                                        lg:max-w-[400px]
                                        dark:hidden
                                    "
                                />

                                <img
                                    src="/images/motolite-logo-dark.png"
                                    alt="Motolite Energy Solutions"
                                    className="
                                        hidden h-auto w-full
                                        max-w-[280px]
                                        object-contain
                                        sm:max-w-[340px]
                                        lg:max-w-[400px]
                                        dark:block
                                    "
                                />

                                <h1
                                    className="
                                        mt-4 text-center
                                        text-lg font-semibold
                                        tracking-tight
                                        sm:text-xl
                                    "
                                >
                                    Field Operations
                                </h1>
                            </div>

                            {/* DIVIDER */}

                            <div className="my-5 border-t border-border sm:my-6" />

                            {/* FORM HEADING */}

                            <div className="mb-5">
                                <h2 className="text-base font-semibold sm:text-lg">
                                    Sign in to your account
                                </h2>

                                <p className="mt-1 text-sm text-muted-foreground">
                                    Enter your username to continue.
                                </p>
                            </div>

                            {/* SESSION STATUS */}

                            {status && (
                                <div
                                    role="status"
                                    className="
                                        mb-5 rounded-md
                                        border border-emerald-500/20
                                        bg-emerald-500/10
                                        px-3 py-2.5 text-sm
                                        text-emerald-700
                                        dark:text-emerald-400
                                    "
                                >
                                    {status}
                                </div>
                            )}

                            {/* PASSKEY AUTHENTICATION */}

                            <PasskeyVerify
                                label="Sign in with a passkey"
                                separator="Or continue with username"
                            />

                            {/* USERNAME AUTHENTICATION */}

                            <form
                                onSubmit={handleSubmit}
                                className="space-y-5"
                            >
                                {/* USERNAME FIELD */}

                                <div className="space-y-2">
                                    <Label
                                        htmlFor="username"
                                        className="text-sm font-medium"
                                    >
                                        Username
                                    </Label>

                                    <Input
                                        id="username"
                                        name="username"
                                        type="text"
                                        value={data.username}
                                        onChange={(e) =>
                                            setData(
                                                'username',
                                                e.target.value,
                                            )
                                        }
                                        required
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        placeholder="Enter your username"
                                        disabled={processing}
                                        className="
                                            h-11 w-full rounded-md
                                            border-input bg-transparent
                                            text-base text-foreground
                                            placeholder:text-muted-foreground
                                            focus-visible:border-[#C81020]
                                            focus-visible:ring-[#C81020]/20
                                            sm:text-sm
                                        "
                                    />

                                    <InputError
                                        message={errors.username}
                                    />

                                    <InputError
                                        message={errors.password}
                                    />
                                </div>

                                {/* REMEMBER ME */}

                                <div className="flex items-center gap-2.5">
                                    <Checkbox
                                        id="remember"
                                        name="remember"
                                        checked={data.remember}
                                        disabled={processing}
                                        onCheckedChange={(checked) =>
                                            setData(
                                                'remember',
                                                checked === true,
                                            )
                                        }
                                        className="
                                            rounded-[4px]
                                            data-[state=checked]:border-[#C81020]
                                            data-[state=checked]:bg-[#C81020]
                                            data-[state=checked]:text-white
                                        "
                                    />

                                    <Label
                                        htmlFor="remember"
                                        className="
                                            cursor-pointer
                                            text-sm font-normal
                                        "
                                    >
                                        Keep me logged in
                                    </Label>
                                </div>

                                {/* LOGIN BUTTON */}

                                <Button
                                    type="submit"
                                    loading={processing}
                                    aria-label="Log in"
                                    data-test="login-button"
                                    className="
                                        h-11 w-full rounded-md
                                        bg-[#C81020]
                                        text-sm font-semibold
                                        text-white shadow-none
                                        transition-colors
                                        hover:bg-[#ad0d1b]
                                        active:bg-[#940b17]
                                        dark:bg-[#C81020]
                                        dark:text-white
                                        dark:hover:bg-[#ad0d1b]
                                    "
                                >
                                    Log in
                                </Button>
                            </form>

                            {/* ACCOUNT ASSISTANCE */}

                            <div className="mt-5 border-t border-border pt-5 sm:mt-6">
                                <p
                                    className="
                                        text-center text-xs
                                        leading-relaxed
                                        text-muted-foreground
                                        sm:text-sm
                                    "
                                >
                                    Need an account? Contact your
                                    system administrator.
                                </p>
                            </div>
                        </section>

                        {/* RESTRICTED ACCESS NOTICE */}

                        <p
                            className="
                                mt-5 px-2 text-center
                                text-xs leading-relaxed
                                text-muted-foreground
                                sm:mt-6 sm:text-sm
                            "
                        >
                            For registered Motolite Energy Solutions
                            personnel only.
                        </p>
                    </div>
                </main>
            </div>
        </>
    );
}

Login.layout = (page: ReactNode) => page;
