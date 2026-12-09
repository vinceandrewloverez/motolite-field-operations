
import type { FormEvent, ReactNode } from 'react';

import {
    FolderKanban,
    Zap,
    CalendarDays,
    ArrowRight,
    Save,
    LockKeyhole,
    Building2,
    BriefcaseBusiness,
    Circle,
    CircleCheck,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type ProjectFormData = {
    classification: string;
    client_name: string;
    city: string;
    province: string;
    job_type: string;

    project_code: string;
    project_name: string;

    client_branch: string;
    site_address: string;
    latitude: string;
    longitude: string;
    site_type: string;
    client_segment: string;
    cluster: string;

    street: string;
    barangay: string;
    region: string;

    system_type: string;
    pv_modules: string;
    inverters: string;
    batteries: string;
    capacity: string;

    start_date: string;
    target_date: string;
};

export type ProjectOptions = {
    job_types: string[];
    classifications: string[];
    site_types: string[];
    client_segments: string[];
    statuses: Record<string, string>;
    system_types: Record<string, string>;
};

export const emptyProject: ProjectFormData = {
    classification: '',
    client_name: '',
    city: '',
    province: '',
    job_type: '',

    project_code: '',
    project_name: '',

    client_branch: '',
    site_address: '',
    latitude: '',
    longitude: '',
    site_type: '',
    client_segment: '',
    cluster: '',

    street: '',
    barangay: '',
    region: '',

    system_type: '',
    pv_modules: '',
    inverters: '',
    batteries: '',
    capacity: '',

    start_date: '',
    target_date: '',
};

type Props = {
    data: ProjectFormData;

    errors: Partial<
        Record<keyof ProjectFormData, string>
    >;

    options: ProjectOptions;
    processing: boolean;
    editing: boolean;

    onChange: (
        key: keyof ProjectFormData,
        value: string,
    ) => void;

    onSubmit: (
        event: FormEvent<HTMLFormElement>,
    ) => void;

    onCancel: () => void;
};

type FieldOptions = {
    required?: boolean;
    placeholder?: string;
    type?: string;
    span?: number;
    readOnly?: boolean;
    displayValue?: string;
    maxLength?: number;
    min?: number;
    max?: number;
};

const selectClass =
    'h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

const regions = [
    'NCR',
    'CAR',
    'Region I',
    'Region II',
    'Region III',
    'Region IV-A',
    'Region IV-B',
    'Region V',
    'Region VI',
    'Region VII',
    'Region VIII',
    'Region IX',
    'Region X',
    'Region XI',
    'Region XII',
    'Region XIII',
    'BARMM',
    'NIR',
];

// Real-time title case, with known acronyms preserved.
const titleCaseFields = new Set<keyof ProjectFormData>([
    'client_name', 'city', 'province', 'client_branch',
    'site_address', 'cluster', 'street', 'barangay',
]);

const acronyms = new Set(['KFC', 'SMIP', 'OMMC', 'NCR', 'PEZA', 'HQ', 'PV']);

function formatProjectText(value: string): string {
    return value.replace(/\p{L}+/gu, (word) => {
        const upper = word.toUpperCase();
        if (acronyms.has(upper)) return upper;
        return word.charAt(0).toUpperCase() + word.slice(1);
    });
}

export default function ProjectForm({
    data,
    errors,
    options,
    processing,
    editing,
    onChange,
    onSubmit,
    onCancel,
}: Props) {

    // REAL-TIME PROJECT NAME GENERATION

    const location = [
        data.city.trim(),
        data.province.trim(),
    ]
        .filter(Boolean)
        .join(', ');

    const generatedName = [
        data.client_name.trim(),
        location,
        data.job_type.trim(),
    ]
        .filter(Boolean)
        .join(' - ');

    function field(
        key: keyof ProjectFormData,
        label: string,
        config: FieldOptions = {},
    ) {
        const {
            required = false,
            placeholder = '',
            type = 'text',
            span = 1,
            readOnly = false,
            displayValue,
            maxLength,
            min,
            max,
        } = config;

        return (
            <div
                className={`project-field ${
                    span === 3
                        ? 'project-span-full'
                        : span === 2
                          ? 'project-span-two'
                          : ''
                }`}
            >
                <FieldLabel
                    htmlFor={key}
                    required={required}
                    readOnly={readOnly}
                >
                    {label}
                </FieldLabel>

                <Input
                    id={key}
                    name={key}
                    type={type}
                    value={displayValue ?? data[key]}
                    required={required}
                    readOnly={readOnly}
                    disabled={processing}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    min={min}
                    max={max}
                    step={
                        type === 'number'
                            ? 'any'
                            : undefined
                    }
                    aria-invalid={Boolean(errors[key])}
                    onChange={(e) => {
                        if (!readOnly) {
                            onChange(
                                key,
                                titleCaseFields.has(key)
                                    ? formatProjectText(e.target.value)
                                    : e.target.value,
                            );
                        }
                    }}
                    className={`h-9 text-sm ${
                        readOnly
                            ? 'bg-muted text-muted-foreground'
                            : ''
                    } ${
                        errors[key]
                            ? 'border-red-500'
                            : ''
                    }`}
                />

                <FieldError message={errors[key]} />
            </div>
        );
    }

    function dropdown(
        key: keyof ProjectFormData,
        label: string,
        choices: Record<string, string>,
        required = false,
    ) {
        return (
            <div className="project-field">

                <FieldLabel
                    htmlFor={key}
                    required={required}
                >
                    {label}
                </FieldLabel>

                <select
                    id={key}
                    name={key}
                    value={data[key]}
                    required={required}
                    disabled={processing}
                    aria-invalid={Boolean(errors[key])}
                    onChange={(e) =>
                        onChange(key, e.target.value)
                    }
                    className={`${selectClass} ${
                        errors[key]
                            ? 'border-red-500'
                            : ''
                    }`}
                >
                    <option value="">
                        Select
                    </option>

                    {Object.entries(choices).map(
                        ([value, text]) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {text}
                            </option>
                        ),
                    )}
                </select>

                <FieldError message={errors[key]} />

            </div>
        );
    }

    function toOptions(values: string[]) {
        return Object.fromEntries(
            values.map((value) => [
                value,
                value,
            ]),
        );
    }

    return (
        <form
            onSubmit={(event) => {
                if (!data.classification) {
                    event.preventDefault();
                    return;
                }
                onSubmit(event);
            }}
            className="compact-project-form space-y-4"
        >

            {/* RESPONSIVE FORM GRID */}

            <style>{`
                .compact-project-form {
                    container-type: inline-size;
                    min-width: 0;
                }

                .project-form-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr);
                    gap: 12px 16px;
                }

                .project-identity-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr);
                    gap: 12px 16px;
                }

                @container (min-width: 540px) {
                    .project-identity-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }

                .project-field {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                    min-width: 0;
                }

                .project-span-full,
                .project-span-two {
                    grid-column: 1 / -1;
                }

                @container (min-width: 540px) {
                    .project-form-grid {
                        grid-template-columns:
                            repeat(2, minmax(0, 1fr));
                    }
                }

                @container (min-width: 850px) {
                    .project-form-grid {
                        grid-template-columns:
                            repeat(3, minmax(0, 1fr));
                    }

                    .project-span-two {
                        grid-column: span 2;
                    }
                }

                .project-field input,
                .project-field select,
                .project-field textarea {
                    width: 100%;
                    min-width: 0;
                }
            `}</style>

            <section className="rounded-xl border bg-card p-4 text-card-foreground shadow-sm space-y-3">
                <div>
                    <FieldLabel required>Project Classification</FieldLabel>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Select the classification of the project to proceed.
                    </p>
                </div>
                <div className="grid grid-cols-2 gap-3" role="group" aria-label="Project Classification">
                    {options.classifications.map((value) => {
                        const selected = data.classification === value;
                        const Icon = value.toLowerCase() === 'internal' ? Building2 : BriefcaseBusiness;
                        return (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={selected}
                                disabled={processing}
                                onClick={() => onChange('classification', value)}
                                className={`flex min-w-0 items-center gap-2 rounded-md border px-3 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${selected ? 'border-foreground/50 bg-muted' : 'border-input bg-background hover:bg-muted/50'}`}
                            >
                                <Icon size={18} className="shrink-0" />
                                <span className="flex-1 capitalize">{value}</span>
                                {selected ? <CircleCheck size={16} className="shrink-0 text-green-600" /> : <Circle size={16} className="shrink-0 text-muted-foreground" />}
                            </button>
                        );
                    })}
                </div>
                <FieldError message={errors.classification} />
            </section>

            {data.classification && (
                <>
            {/* PROJECT INFORMATION */}

            <section className="rounded-xl border bg-card text-card-foreground shadow-sm">

                <SectionHeader
                    icon={<FolderKanban size={17} />}
                    title="Project Information"
                    description="Client, location, and project classification."
                />

                <div className="space-y-4 p-4">

                    <div className="project-identity-grid">

                        {field('project_code', 'Project Code', {
                            readOnly: true,
                            displayValue: data.project_code,
                            placeholder: 'Awaiting project code',
                        })}

                        {field('project_name', 'Project Name', {
                            readOnly: true,
                            displayValue: generatedName,
                            placeholder: 'Automatically generated',
                        })}
                    

                    </div>

                    <div className="border-t" />

                    {/* PRIMARY REQUIRED INPUTS */}

                    <div className="project-form-grid">

                        {field(
                            'client_name',
                            'Client Name',
                            {
                                required: true,
                                placeholder: 'Enter client name',
                                maxLength: 100,
                            },
                        )}

                        {field(
                            'city',
                            'Town / City',
                            {
                                required: true,
                                placeholder: 'e.g. Unisan',
                                maxLength: 60,
                            },
                        )}

                        {field(
                            'province',
                            'Province',
                            {
                                required: true,
                                placeholder: 'e.g. Quezon',
                                maxLength: 60,
                            },
                        )}

                        {dropdown(
                            'job_type',
                            'Job Type',
                            toOptions(options.job_types),
                            true,
                        )}

                        {field(
                            'client_branch',
                            'Client Branch (Optional)',
                            {
                                placeholder: 'Branch name',
                                maxLength: 255,
                            },
                        )}

                        {/* SITE ADDRESS */}

                        <div className="project-field project-span-full">

                            <FieldLabel
                                htmlFor="site_address"
                                required
                            >
                                Site Address
                            </FieldLabel>

                            <textarea
                                id="site_address"
                                name="site_address"
                                value={data.site_address}
                                required
                                disabled={processing}
                                maxLength={2000}
                                rows={2}
                                placeholder="Building, street, barangay, or complete site address"
                                aria-invalid={Boolean(
                                    errors.site_address,
                                )}
                                onChange={(e) =>
                                    onChange(
                                        'site_address',
                                        formatProjectText(e.target.value),
                                    )
                                }
                                className={`min-h-14 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                    errors.site_address
                                        ? 'border-red-500'
                                        : ''
                                }`}
                            />

                            <FieldError
                                message={errors.site_address}
                            />

                        </div>

                        {/* COORDINATES */}

                        {field(
                            'latitude',
                            'Latitude',
                            {
                                type: 'number',
                                min: -90,
                                max: 90,
                                required: Boolean(
                                    data.longitude,
                                ),
                            },
                        )}

                        {field(
                            'longitude',
                            'Longitude',
                            {
                                type: 'number',
                                min: -180,
                                max: 180,
                                required: Boolean(
                                    data.latitude,
                                ),
                            },
                        )}

                        {dropdown(
                            'site_type',
                            'Site Type',
                            toOptions(
                                options.site_types,
                            ),
                            true,
                        )}

                        {dropdown(
                            'client_segment',
                            'Client Segment',
                            toOptions(
                                options.client_segments,
                            ),
                            true,
                        )}

                        {field(
                            'cluster',
                            'Cluster',
                            {
                                placeholder: 'Assigned cluster',
                            },
                        )}

                        {/* WORKFLOW-CONTROLLED STATUS */}

                        <div className="project-field">

                            <FieldLabel readOnly>
                                Project Status
                            </FieldLabel>

                            <Input
                                aria-label="Project Status"
                                value={
                                    editing
                                        ? 'Existing status retained'
                                        : 'Planned'
                                }
                                readOnly
                                className="h-9 bg-muted text-sm text-muted-foreground"
                            />

                        </div>

                    </div>

                    {/* OPTIONAL STRUCTURED ADDRESS */}

                    <details className="rounded-lg border">

                        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground">

                            Additional address details

                        </summary>

                        <div className="project-form-grid border-t p-3">

                            {field(
                                'street',
                                'Street / Building',
                            )}

                            {field(
                                'barangay',
                                'Barangay',
                            )}

                            {dropdown(
                                'region',
                                'Region',
                                toOptions(regions),
                            )}

                        </div>

                    </details>

                </div>
            </section>

            {/* SYSTEM SPECIFICATIONS */}

            <section className="rounded-xl border bg-card text-card-foreground shadow-sm">

                <SectionHeader
                    icon={<Zap size={17} />}
                    title="System Specifications"
                    description="Initial technical details, if available."
                />

                <div className="project-form-grid p-4">

                    {dropdown(
                        'system_type',
                        'System Type',
                        options.system_types,
                    )}

                    {field(
                        'capacity',
                        'System Capacity',
                        {
                            placeholder: 'e.g. 100 kWp',
                        },
                    )}

                    {field(
                        'pv_modules',
                        'PV Modules',
                        {
                            placeholder: 'Quantity / Brand / Model',
                        },
                    )}

                    {field(
                        'inverters',
                        'Inverters',
                        {
                            placeholder: 'Quantity / Brand / Model',
                        },
                    )}

                    {field(
                        'batteries',
                        'Batteries',
                        {
                            placeholder: 'Quantity / Brand / Model',
                        },
                    )}

                </div>

            </section>

            {/* PROJECT SCHEDULE */}

            <section className="rounded-xl border bg-card text-card-foreground shadow-sm">

                <SectionHeader
                    icon={<CalendarDays size={17} />}
                    title="Project Schedule"
                    description="Preliminary project timeline."
                />

                <div className="project-form-grid p-4">

                    {field(
                        'start_date',
                        'Proposed Start Date',
                        {
                            type: 'date',
                        },
                    )}

                    {field(
                        'target_date',
                        'Target Completion Date',
                        {
                            type: 'date',
                        },
                    )}

                </div>

            </section>

                </>
            )}

            {/* FORM ACTIONS */}

            <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-sm">

                <div>
                    <p className="text-xs text-muted-foreground">
                        <span className="text-red-600">*</span>
                        {' '}Required fields
                    </p>

                    {data.classification && !editing && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Next stage: Design Documentation
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-2">

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onCancel}
                        disabled={processing}
                    >
                        Cancel
                    </Button>

                    {data.classification && (
                    <Button
                        type="submit"
                        size="sm"
                        disabled={processing}
                    >
                        <Save size={15} />

                        {processing
                            ? 'Saving...'
                            : editing
                              ? 'Save Changes'
                              : 'Save & Register'}

                        {!editing && !processing && (
                            <ArrowRight size={14} />
                        )}
                    </Button>
                    )}

                </div>
            </div>

        </form>
    );
}

// REUSABLE SECTION HEADER

function SectionHeader({
    icon,
    title,
    description,
}: {
    icon: ReactNode;
    title: string;
    description: string;
}) {
    return (
        <div className="flex items-center gap-3 border-b px-4 py-3">

            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                {icon}
            </div>

            <div>
                <h2 className="text-sm font-semibold">
                    {title}
                </h2>

                <p className="mt-0.5 text-xs text-muted-foreground">
                    {description}
                </p>
            </div>

        </div>
    );
}

// REUSABLE FIELD LABEL

function FieldLabel({
    children,
    htmlFor,
    required = false,
    readOnly = false,
}: {
    children: ReactNode;
    htmlFor?: string;
    required?: boolean;
    readOnly?: boolean;
}) {
    return (
        <label
            htmlFor={htmlFor}
            className="flex items-center gap-1 text-xs font-medium text-foreground"
        >
            {children}

            {required && (
                <span className="text-red-600">
                    *
                </span>
            )}

            {readOnly && (
                <LockKeyhole
                    size={11}
                    className="text-muted-foreground"
                />
            )}

        </label>
    );
}

// REUSABLE VALIDATION MESSAGE

function FieldError({
    message,
}: {
    message?: string;
}) {
    if (!message) return null;

    return (
        <p
            role="alert"
            className="text-[11px] text-red-600 dark:text-red-400"
        >
            {message}
        </p>
    );
}
