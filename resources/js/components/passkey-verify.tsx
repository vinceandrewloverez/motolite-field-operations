
import type { UrlMethodPair } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { usePasskeyVerify } from '@laravel/passkeys/react';
import { KeyRound } from 'lucide-react';

import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';

type Props = {
    routes?: {
        options: UrlMethodPair;
        submit: UrlMethodPair;
    };
    label?: string;
    loadingLabel?: string;
    separator?: string;
};

export default function PasskeyVerify({
    routes,
    label,
    loadingLabel,
    separator,
}: Props = {}) {
    const { verify, isLoading, error, isSupported } =
        usePasskeyVerify({
            ...(routes && {
                routes: {
                    options: routes.options.url,
                    submit: routes.submit.url,
                },
            }),

            onSuccess: (response) => {
                router.visit(
                    response.redirect ?? '/dashboard',
                );
            },
        });

    if (!isSupported) {
        return null;
    }

    return (
        <>
            <div className="grid gap-2">
                <Button
                    type="button"
                    variant="outline"
                    loading={isLoading}
                    aria-label={
                        isLoading
                            ? loadingLabel ?? 'Authenticating'
                            : label ?? 'Sign in with a passkey'
                    }
                    className="
                        h-11 w-full rounded-md
                        border-border bg-transparent
                        text-foreground shadow-none
                        hover:bg-muted
                        hover:text-foreground
                    "
                    onClick={() => {
                        if (!isLoading) {
                            void verify();
                        }
                    }}
                >
                    <KeyRound className="size-4" />

                    {label ?? 'Sign in with a passkey'}
                </Button>

                {error && (
                    <InputError
                        message={error}
                        className="text-center"
                    />
                )}
            </div>

            <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />

                <span className="shrink-0 text-xs text-muted-foreground">
                    {separator ?? 'Or continue with username'}
                </span>

                <div className="h-px flex-1 bg-border" />
            </div>
        </>
    );
}
