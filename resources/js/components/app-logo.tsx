export default function AppLogo() {
    return (
        <div className="flex w-full items-center justify-center">
            <img
                src="/images/motolite-logo.png"
                alt="Motolite Energy Solutions"
                className="h-auto w-full max-w-[230px] object-contain dark:hidden"
            />

            <img
                src="/images/motolite-logo-dark.png"
                alt="Motolite Energy Solutions"
                className="hidden h-auto w-full max-w-[230px] object-contain dark:block"
            />
        </div>
    );
}