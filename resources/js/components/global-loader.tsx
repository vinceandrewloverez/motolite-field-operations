
import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Loader from '@/components/ui/loader';

export default function GlobalLoader() {
    const [loading, setLoading] = useState(false);

    const pending = useRef(new Set<object>());

    const timer = useRef<
        ReturnType<typeof setTimeout> | null
    >(null);

    useEffect(() => {
        const removeStart = router.on('start', (event) => {
            const visit = event.detail.visit;
            const method = visit.method.toLowerCase();

            // Ignore navigation, filtering, and pagination.
            if (!['post', 'put', 'patch'].includes(method)) {
                return;
            }

            pending.current.add(visit);

            if (pending.current.size === 1) {
                timer.current = setTimeout(() => {
                    setLoading(true);
                }, 150);
            }
        });

        const removeFinish = router.on('finish', (event) => {
            const visit = event.detail.visit;

            if (!pending.current.delete(visit)) {
                return;
            }

            if (pending.current.size === 0) {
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
                timer.current = null;
            }

            pending.current.clear();
        };
    }, []);

    if (!loading) return null;

    return <Loader variant="overlay" size="xl" />;
}
