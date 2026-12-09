import { Form, Head } from '@inertiajs/react';
import { ShieldCheck, LockKeyhole } from 'lucide-react';

import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/password/confirm';

/* @chisel-passkeys */
import {
    index as confirmOptions,
    store as confirmStore,
} from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyConfirmationController';

import PasskeyVerify from '@/components/passkey-verify';
/* @end-chisel-passkeys */

export default function ConfirmPassword() {
    return (
        <>
            <Head title="Confirm password" />

            <div className="space-y-6">

                {/* SECURITY INDICATOR */}

                <div className="flex justify-center">
                    <div className="flex size-16 items-center justify-center rounded-2xl bg-red-50 text-[#C81020] dark:bg-red-950/40 dark:text-red-400">
                        <ShieldCheck className="size-8" />
                    </div>
                </div>

                {/* PASSKEY CONFIRMATION */}

                {/* @chisel-passkeys */}
                <PasskeyVerify
                    routes={{
                        options: confirmOptions(),
                        submit: confirmStore(),
                    }}
                    label="Confirm with passkey"
                    loadingLabel="Confirming..."
                    separator="Or confirm with password"
                />
                {/* @end-chisel-passkeys */}

                {/* PASSWORD CONFIRMATION */}

                <Form
                    {...store.form()}
                    resetOnSuccess={['password']}
                >
                    {({ processing, errors }) => (
                        <div className="space-y-5">

                            <div className="grid gap-2">
                                <Label
                                    htmlFor="password"
                                    className="text-sm font-medium"
                                >
                                    Current password
                                </Label>

                                <PasswordInput
                                    id="password"
                                    name="password"
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                    className="h-11 rounded-xl"
                                    autoFocus
                                    required
                                />

                                <InputError
                                    message={errors.password}
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={processing}
                                data-test="confirm-password-button"
                                className="h-11 w-full rounded-full bg-[#C81020] font-semibold text-white transition-colors hover:bg-[#A50D1A]"
                            >
                                {processing ? (
                                    <Spinner />
                                ) : (
                                    <LockKeyhole className="size-4" />
                                )}

                                {processing
                                    ? 'Confirming...'
                                    : 'Confirm password'}
                            </Button>

                        </div>
                    )}
                </Form>

                {/* SECURITY NOTICE */}

                <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-3">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />

                    <p className="text-xs leading-relaxed text-muted-foreground">
                        For your protection, password confirmation
                        is required before accessing sensitive
                        account settings.
                    </p>
                </div>

            </div>
        </>
    );
}

ConfirmPassword.layout = {
    title: 'Security verification',
    description:
        'Confirm your identity to securely continue to your account settings.',
};