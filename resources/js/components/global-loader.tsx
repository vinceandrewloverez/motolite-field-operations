
import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Loader from '@/components/ui/loader';

export default function GlobalLoader() {
    const [loading, setLoading] = useState(false);

    const pending = useRef(0);

    const timer = useRef<
        ReturnType<typeof setTimeout> | null
    >(null);

    useEffect(() => {
        const removeStart = router.on('start', () => {
            pending.current += 1;

            if (pending.current === 1) {
                timer.current = setTimeout(() => {
                    setLoading(true);
                }, 150);
            }
        });

        const removeFinish = router.on('finish', () => {
            pending.current = Math.max(
                0,
                pending.current - 1,
            );

            if (pending.current === 0) {
                if (timer.current) {
                    clearTimeout(timer.current);
                    timer.current = null;
                }

                setLoading(false);
            }
        });

        return () => {
            removeStart();
            removeFinish();

            if (timer.current) {
                clearTimeout(timer.current);
            }

            pending.current = 0;
        };
    }, []);

    if (!loading) return null;

    return (
        <Loader
            variant="overlay"
            size="xl"
        />
    );
}
