<?php

namespace App\Services;

use App\Models\ServiceReport;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ServiceReportValidationService
{
    // Catalog adapted from the existing Planner Service Report preview
    // and the approved report references. Keys are stable identifiers.
    public const READINGS = [
        'grid_voltage_ln' => ['label' => 'Grid voltage L-N', 'unit' => 'V', 'type' => 'number'],
        'grid_voltage_ll' => ['label' => 'Grid voltage L-L', 'unit' => 'V', 'type' => 'number'],
        'pv_voltage' => ['label' => 'PV voltage', 'unit' => 'V DC', 'type' => 'number'],
        'pv_current' => ['label' => 'PV current', 'unit' => 'A DC', 'type' => 'number'],
        'pv_power' => ['label' => 'PV power', 'unit' => 'kW', 'type' => 'number'],
        'inverter_output' => ['label' => 'Inverter output', 'unit' => 'kW', 'type' => 'number'],
        'insulation_resistance' => ['label' => 'Insulation resistance', 'unit' => 'MΩ', 'type' => 'number'],
        'ground_resistance' => ['label' => 'Ground resistance', 'unit' => 'Ω', 'type' => 'number'],
        'alarm_fault_code' => ['label' => 'Alarm / fault code', 'unit' => 'code', 'type' => 'text'],
    ];

    public const TESTS = [
        'visual_inspection' => 'Visual inspection',
        'electrical_safety' => 'Electrical safety / protection',
        'pv_inverter' => 'PV / inverter operation',
        'battery_operation' => 'Battery operation',
        'monitoring_communications' => 'Monitoring / communications',
        'performance_functional' => 'Performance / functional test',
    ];

    public const SITE_CHECKS = [
        'weather_site_conditions' => 'Weather and site conditions',
        'roof_mounting' => 'Roof and mounting structure',
        'electrical_panels' => 'Electrical panels and protection',
        'cabling' => 'Cables, conduits and terminations',
        'equipment' => 'Inverter, BESS or EVSE',
        'grounding' => 'Grounding and bonding',
        'ppe_work_area' => 'PPE and work area',
    ];

    public const SIGN_OFF_ROLES = [
        'prepared_by' => 'Prepared / performed by',
        'checked_by' => 'Checked by',
        'client_representative' => 'Client / site representative',
    ];

    public const TEST_RESULTS = [
        'pass', 'fail', 'not_applicable', 'not_recorded',
    ];

    public const SITE_RESULTS = [
        'compliant', 'non_compliant', 'not_applicable', 'not_assessed',
    ];

    public function catalogs(): array
    {
        return [
            'readings' => self::READINGS,
            'tests' => self::TESTS,
            'site_checks' => self::SITE_CHECKS,
            'sign_off_roles' => self::SIGN_OFF_ROLES,
        ];
    }

    /**
     * Validate the draft payload without making database changes.
     * The workflow service saves only these validated fields.
     *
     * Omitted values remain omitted; blank measurements stay null.
     * The server, not the browser, controls the technical catalog.
     */
    public function validateDraft(ServiceReport $report, array $input): array
    {
        $rules = [
            'start_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'end_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'location' => ['sometimes', 'nullable', 'string', 'max:500'],

            'crew' => ['sometimes', 'array', 'max:1000'],
            'crew.*' => ['required', 'array:worker_id,attendance_status,fitness_status'],
            'crew.*.worker_id' => ['required', 'integer', 'min:1', 'distinct'],
            'crew.*.attendance_status' => ['required', Rule::in(['present', 'absent', 'late', 'excused', 'unmarked'])],
            'crew.*.fitness_status' => ['nullable', Rule::in(['fit', 'unfit', 'not_assessed'])],

            'site_checks' => ['sometimes', 'array', 'max:7'],
            'site_checks.*' => ['required', 'array:id,status,finding'],
            'site_checks.*.id' => ['required', 'distinct', Rule::in(array_keys(self::SITE_CHECKS))],
            'site_checks.*.status' => ['nullable', Rule::in(self::SITE_RESULTS)],
            'site_checks.*.finding' => ['nullable', 'string', 'max:5000'],

            'weather' => ['sometimes', 'array', 'max:24'],
            'weather.*' => ['required', 'array:hour,condition,interrupted,remarks'],
            'weather.*.hour' => ['required', 'integer', 'between:0,23', 'distinct'],
            'weather.*.condition' => ['nullable', 'string', 'max:50'],
            'weather.*.interrupted' => ['nullable', 'boolean'],
            'weather.*.remarks' => ['nullable', 'string', 'max:1000'],

            'system_information' => ['sometimes', 'array:pv_capacity,pv_modules,inverter,serial_number,battery,monitoring,system_status'],

            'activities' => ['sometimes', 'array', 'max:200'],
            'activities.*' => ['required', 'array:id,activity_name,description,quantity,unit,accomplishment,remarks'],
            'activities.*.id' => ['nullable', 'integer', 'min:1', 'distinct'],
            'activities.*.activity_name' => ['required', 'string', 'max:255'],
            'activities.*.description' => ['nullable', 'string', 'max:10000'],
            'activities.*.quantity' => ['nullable', 'regex:/^\d{1,11}(?:\.\d{1,4})?$/'],
            'activities.*.unit' => ['nullable', 'string', 'max:50'],
            'activities.*.accomplishment' => ['nullable', 'string', 'max:10000'],
            'activities.*.remarks' => ['nullable', 'string', 'max:10000'],

            'readings' => ['sometimes', 'array', 'max:9'],
            'readings.*' => ['required', 'array:id,before,after,interpretation'],
            'readings.*.id' => ['required', 'distinct', Rule::in(array_keys(self::READINGS))],
            'readings.*.before' => ['nullable'],
            'readings.*.after' => ['nullable'],
            'readings.*.interpretation' => ['nullable', 'string', 'max:5000'],

            'tests' => ['sometimes', 'array', 'max:6'],
            'tests.*' => ['required', 'array:id,result,observation'],
            'tests.*.id' => ['required', 'distinct', Rule::in(array_keys(self::TESTS))],
            'tests.*.result' => ['nullable', Rule::in(self::TEST_RESULTS)],
            'tests.*.observation' => ['nullable', 'string', 'max:5000'],

            'thermal_scan' => ['sometimes', 'array:ambient_temperature,components'],
            'thermal_scan.ambient_temperature' => ['nullable', 'numeric'],
            'thermal_scan.components' => ['nullable', 'array', 'max:100'],
            'thermal_scan.components.*' => ['required', 'array:component,temperature,observation'],
            'thermal_scan.components.*.component' => ['required', 'string', 'max:255', 'distinct'],
            'thermal_scan.components.*.temperature' => ['nullable', 'numeric'],
            'thermal_scan.components.*.observation' => ['nullable', 'string', 'max:5000'],

            'overall_outcome' => ['sometimes', 'nullable', 'string', 'max:100'],
            'findings' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'recommendations' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'follow_up_actions' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'follow_up_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],

            // Role-specific confirmation; handwritten signature files
            // are handled separately by the authorized attachment service.
            'sign_off' => ['sometimes', 'array:'.implode(',', array_keys(self::SIGN_OFF_ROLES))],
            'sign_off.*' => ['array:name,designation,confirmed'],
            'sign_off.*.name' => ['nullable', 'string', 'max:255'],
            'sign_off.*.designation' => ['nullable', 'string', 'max:150'],
            'sign_off.*.confirmed' => ['nullable', 'boolean'],
        ];

        foreach ([
            'pv_capacity', 'pv_modules', 'inverter', 'serial_number',
            'battery', 'monitoring', 'system_status',
        ] as $key) {
            $rules['system_information.'.$key] = ['nullable', 'string', 'max:500'];
        }

        $validator = Validator::make($input, $rules);

        $validator->after(function ($validator) use ($report, $input) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $start = array_key_exists('start_time', $input)
                ? $input['start_time']
                : ($report->start_time ? substr((string) $report->start_time, 0, 5) : null);
            $end = array_key_exists('end_time', $input)
                ? $input['end_time']
                : ($report->end_time ? substr((string) $report->end_time, 0, 5) : null);
            if ($start && $end && $end < $start) {
                $validator->errors()->add('end_time', 'End time cannot precede start time.');
            }

            if (! $report->allowsActivities() && ! empty($input['activities'])) {
                $validator->errors()->add('activities', 'Commissioning reports do not contain installation activities.');
            }

            if (! $report->allowsTechnicalChecks()) {
                foreach (['readings', 'tests', 'thermal_scan'] as $field) {
                    if (! empty($input[$field])) {
                        $validator->errors()->add($field, 'Technical checks are not enabled for this daily report job type.');
                    }
                }
            }

            if (! empty($input['progress'])) {
                $validator->errors()->add('progress', 'Progress entries must be saved through the project activity progress service.');
            }

            $workerIds = collect($report->crew_snapshot ?? [])->pluck('worker_id')
                ->map(fn ($id) => (int) $id)->all();

            foreach ($input['crew'] ?? [] as $index => $row) {
                if (! in_array((int) $row['worker_id'], $workerIds, true)) {
                    $validator->errors()->add('crew.'.$index.'.worker_id', 'Worker is not part of this report\'s assigned roster.');
                }

                if (! in_array($row['attendance_status'], ['present', 'late'], true)
                    && filled($row['fitness_status'] ?? null)
                    && $row['fitness_status'] !== 'not_assessed') {
                    $validator->errors()->add('crew.'.$index.'.fitness_status', 'Assess only a present or late crew member.');
                }
            }

            foreach ($input['readings'] ?? [] as $index => $row) {
                $definition = self::READINGS[$row['id']];
                foreach (['before', 'after'] as $part) {
                    $value = $row[$part] ?? null;

                    if ($value === null || $value === '') {
                        continue;
                    }

                    if (! $this->validReadingValue($definition, $value)) {
                        $validator->errors()->add(
                            'readings.'.$index.'.'.$part,
                            $definition['type'] === 'number'
                                ? 'Enter a valid numeric reading or leave it blank.'
                                : 'Enter a text or numeric code of no more than 100 characters.'
                        );
                    }
                }
            }
        });

        $validated = $validator->validate();

        // Serialize reading values without converting blank or missing values to zero.
        if (array_key_exists('readings', $validated)) {
            $validated['readings'] = array_map(function ($row) {
                foreach (['before', 'after'] as $field) {
                    $value = $row[$field] ?? null;
                    $row[$field] = $value === null || trim((string) $value) === ''
                        ? null
                        : trim((string) $value);
                }

                return $row;
            }, $validated['readings']);
        }

        return $validated;
    }

    /**
     * Validate the actual persisted report before submission.
     *
     * Planned-activity availability and progress completion MUST be
     * determined by the server-side progress service, not request flags.
     * No default is supplied for either argument.
     */
    public function validateSubmission(
        ServiceReport $report,
        bool $plannedActivitiesExist,
        bool $progressVerified
    ): void {
        $errors = [];

        if (! $report->isEditable()) {
            $errors['status'] = 'Only a draft or returned report can be submitted.';
        }

        if (! filled($report->overall_outcome)) {
            $errors['overall_outcome'] = 'Select the overall service outcome.';
        }

        if ($report->requiresActivities()
            && ! $report->activities()->whereNotNull('activity_name')->get()
                ->contains(fn ($row) => filled($row->activity_name))) {
            $errors['activities'] = 'Record at least one activity performed.';
        }

        if (! $report->allowsActivities() && $report->activities()->exists()) {
            $errors['activities'] = 'Commissioning reports cannot contain activities.';
        }

        if ($report->isProgressEligibleJob() && $plannedActivitiesExist && ! $progressVerified) {
            $errors['progress'] = 'Complete the planned and actual progress for the project activities.';
        }

        if ($report->requiresTechnicalChecks()) {
            $this->validateCommissioningTechnicalChecks($report, $errors);
        }

        // Optional daily technical rows may be incomplete. They are
        // never interpreted as passed or compliant merely by omission.
        $signoff = $report->sign_off ?? [];

        foreach (self::SIGN_OFF_ROLES as $role => $label) {
            $entry = $signoff[$role] ?? [];
            if (! filled($entry['name'] ?? null)
                || ! $this->confirmed($entry['confirmed'] ?? false)) {
                $errors['sign_off.'.$role] = $label.' name and confirmation are required.';
            }
        }

        $start = $report->start_time;
        $end = $report->end_time;
        if ($start && $end && $end < $start) {
            $errors['end_time'] = 'End time cannot precede start time.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function validateCommissioningTechnicalChecks(ServiceReport $report, array &$errors): void
    {
        $readings = collect($report->readings ?? [])->keyBy('id');

        foreach (self::READINGS as $id => $definition) {
            $row = $readings->get($id, []);
            $after = $row['after'] ?? null;

            if ($after === null || $after === '' || ! $this->validReadingValue($definition, $after)) {
                $errors['readings.'.$id.'.after'] = 'Record the after-service value for '.$definition['label'].'.';
            }
        }

        $tests = collect($report->tests ?? [])->keyBy('id');

        foreach (self::TESTS as $id => $label) {
            $row = $tests->get($id, []);
            $result = $row['result'] ?? null;

            if (! in_array($result, ['pass', 'fail', 'not_applicable'], true)) {
                $errors['tests.'.$id] = 'Record a result for '.$label.'.';
            } elseif ($result === 'not_applicable' && ! filled($row['observation'] ?? null)) {
                $errors['tests.'.$id] = 'Explain why '.$label.' is not applicable.';
            }
        }

        $thermal = $report->thermal_scan ?? [];
        if (! $this->validNumber($thermal['ambient_temperature'] ?? null)) {
            $errors['thermal_scan.ambient_temperature'] = 'Record the ambient temperature.';
        }

        $components = $thermal['components'] ?? [];
        if ($components === []) {
            $errors['thermal_scan.components'] = 'Record at least one scanned component.';
        }

        foreach ($components as $index => $component) {
            if (! filled($component['component'] ?? null)
                || ! $this->validNumber($component['temperature'] ?? null)) {
                $errors['thermal_scan.components.'.$index] = 'Record the component and its measured temperature.';
            }
        }
    }

    /**
     * Review validation: an incomplete or failed commissioning report
     * may be returned for corrections. A daily report can document
     * unresolved work or failed optional tests without claiming
     * that the system is operationally ready.
     */
    public function validateApproval(ServiceReport $report): void
    {
        if (! $report->isAwaitingReview()) {
            throw ValidationException::withMessages(['status' => 'This report is not awaiting review.']);
        }

        if (! $report->isCommissioning()) {
            return;
        }

        $errors = [];
        $this->validateCommissioningTechnicalChecks($report, $errors);

        if (! collect($report->tests ?? [])->contains(fn ($row) => ($row['result'] ?? null) === 'pass')) {
            $errors['tests'] = 'Commissioning must record at least one passed test; not applicable is not a pass.';
        }

        foreach ($report->tests ?? [] as $row) {
            if (($row['result'] ?? null) === 'fail') {
                $errors['tests'] = 'Commissioning contains a failed test. Return the report for correction.';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function validReadingValue(array $definition, mixed $value): bool
    {
        if ($definition['type'] === 'number') {
            return $this->validNumber($value);
        }

        return (is_string($value) || is_int($value) || is_float($value))
            && trim((string) $value) !== ''
            && mb_strlen((string) $value, 'UTF-8') <= 100;
    }

    private function validNumber(mixed $value): bool
    {
        return (is_int($value) || is_float($value) || is_string($value))
            && is_numeric($value)
            && is_finite((float) $value);
    }

    private function confirmed(mixed $value): bool
    {
        return in_array($value, [true, 1, '1'], true);
    }
}

