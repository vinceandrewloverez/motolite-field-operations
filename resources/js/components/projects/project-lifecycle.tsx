
import {
    Check,
    Lock,
    CircleDot,
    PauseCircle,
} from 'lucide-react';

const stages = [
    {
        value: 'registration',
        label: 'Registration',
        role: 'Project Planner',
    },
    {
        value: 'design_documentation',
        label: 'Design Documentation',
        role: 'Designer',
    },
    {
        value: 'material_requisition',
        label: 'Material Requisition',
        role: 'Planner / Warehouseman',
    },
    {
        value: 'deployment_preparation',
        label: 'Deployment Preparation',
        role: 'Project Planner',
    },
    {
        value: 'deployment',
        label: 'Deployment',
        role: 'Project Planner',
    },
    {
        value: 'attendance',
        label: 'Attendance',
        role: 'Foreman / Leadman',
    },
    {
        value: 'toolbox_talk',
        label: 'Toolbox Talk',
        role: 'Foreman / Leadman',
    },
    {
        value: 'service_report',
        label: 'Service Report',
        role: 'Foreman / Leadman',
    },
    {
        value: 'daily_operations',
        label: 'Daily Operations',
        role: 'Foreman / Leadman',
    },
    {
        value: 'site_acceptance',
        label: 'Site Acceptance',
        role: 'Foreman / Leadman',
    },
    {
        value: 'project_closeout',
        label: 'Project Closeout',
        role: 'Project Planner',
    },
    {
        value: 'completed',
        label: 'Completed',
        role: 'Project Planner',
    },
];

type Props = {
    currentStage: string;
    status: string;
    holdReason?: string | null;
};

export default function ProjectLifecycle({
    currentStage,
    status,
    holdReason,
}: Props) {
    const currentIndex = stages.findIndex(
        (stage) => stage.value === currentStage,
    );

    const isOnHold = status === 'on_hold';

    const isCompleted =
        status === 'completed' &&
        currentStage === 'completed';

    return (
        <section className="rounded-lg border border-zinc-200 bg-white p-5">

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-bold text-[#11166B]">
                        Project Lifecycle
                    </h2>

                    <p className="mt-1 text-xs text-zinc-500">
                        Project workflow and operational milestones.
                    </p>
                </div>

                <span className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-600">
                    Stage {currentIndex >= 0
                        ? currentIndex + 1
                        : '—'} of {stages.length}
                </span>
            </div>

            {isOnHold && (
                <div className="mb-5 flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-4">

                    <PauseCircle
                        size={20}
                        className="shrink-0 text-amber-600"
                    />

                    <div>
                        <p className="text-sm font-semibold text-amber-800">
                            Project On Hold
                        </p>

                        <p className="mt-1 text-xs text-amber-700">
                            {holdReason ||
                                'Awaiting required resources.'}
                        </p>
                    </div>
                </div>
            )}

            <div className="overflow-x-auto pb-3">

                <div className="flex min-w-[1300px]">

                    {stages.map((stage, index) => {
                        const done =
                            isCompleted ||
                            index < currentIndex;

                        const active =
                            !isCompleted &&
                            index === currentIndex;

                        return (
                            <div
                                key={stage.value}
                                className="min-w-[110px] flex-1"
                            >
                                <div className="mb-3 flex items-center">

                                    <div
                                        className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 ${
                                            done
                                                ? 'border-[#13803D] bg-[#13803D] text-white'
                                                : active
                                                  ? isOnHold
                                                      ? 'border-amber-500 bg-amber-50 text-amber-600'
                                                      : 'border-[#11166B] bg-[#11166B] text-white'
                                                  : 'border-zinc-200 bg-zinc-50 text-zinc-400'
                                        }`}
                                    >
                                        {done ? (
                                            <Check size={15} />
                                        ) : active ? (
                                            isOnHold ? (
                                                <PauseCircle size={15} />
                                            ) : (
                                                <CircleDot size={15} />
                                            )
                                        ) : (
                                            <Lock size={12} />
                                        )}
                                    </div>

                                    {index < stages.length - 1 && (
                                        <div
                                            className={`h-0.5 flex-1 ${
                                                done
                                                    ? 'bg-[#13803D]'
                                                    : 'bg-zinc-200'
                                            }`}
                                        />
                                    )}

                                </div>

                                <div className="pr-3">
                                    <p
                                        className={`text-xs font-semibold ${
                                            done
                                                ? 'text-[#13803D]'
                                                : active
                                                  ? 'text-[#11166B]'
                                                  : 'text-zinc-400'
                                        }`}
                                    >
                                        {stage.label}
                                    </p>

                                    <p className="mt-1 text-[10px] text-zinc-500">
                                        {stage.role}
                                    </p>

                                    <p className="mt-2 text-[10px] font-medium text-zinc-500">
                                        {done
                                            ? 'Completed'
                                            : active
                                              ? isOnHold
                                                  ? 'On Hold'
                                                  : 'Current Stage'
                                              : 'Locked'}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-200 pt-4 text-[11px] text-zinc-500">

                <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-[#13803D]" />
                    Completed
                </span>

                <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-[#11166B]" />
                    Current Stage
                </span>

                <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-amber-500" />
                    On Hold
                </span>

                <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-zinc-300" />
                    Locked
                </span>

            </div>
        </section>
    );
}
