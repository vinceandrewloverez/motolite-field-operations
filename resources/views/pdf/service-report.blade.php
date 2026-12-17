@extends('pdf.layouts.corporate')

@php
    // These variables come exclusively from ServiceReportPdfService.
    $section = 0;
    $display = static function ($value) {
        if ($value === null || $value === '') return 'Not recorded';
        if (is_bool($value)) return $value ? 'Yes' : 'No';
        return is_scalar($value) ? (string) $value : 'Not recorded';
    };
    $pct = static fn ($value) => is_numeric($value)
        ? rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.').'%' : 'Not recorded';
    $time = static fn ($value) => $value ? substr((string) $value, 0, 5) : 'Not recorded';
    $tone = static function ($value) {
        return match (strtolower((string) $value)) {
            'approved', 'pass', 'compliant', 'fit', 'present', 'completed', 'successful' => 'status-success',
            'fail', 'non compliant', 'unfit', 'absent', 'unsuccessful' => 'status-danger',
            'late', 'returned for revision', 'not assessed', 'not recorded', 'unmarked' => 'status-warning',
            default => 'status-neutral',
        };
    };
    // Match RadialWeatherDial and weatherOptions in service-report-assessments.tsx.
    // The PDF is read-only: no transient selection highlights or eraser.
    $weatherPalette = [
        'sunny' => ['number' => 1, 'label' => 'Sunny / Fair', 'color' => '#f6c344', 'text' => '#332300'],
        'cloudy' => ['number' => 2, 'label' => 'Cloudy / Dry', 'color' => '#a1a9b5', 'text' => '#29313d'],
        'light_rain' => ['number' => 3, 'label' => 'Light / Intermittent Rain', 'color' => '#58a6da', 'text' => '#0e2d4a'],
        'heavy_rain' => ['number' => 4, 'label' => 'Heavy Rain', 'color' => '#245899', 'text' => '#ffffff'],
        'thunderstorm' => ['number' => 5, 'label' => 'Thunderstorm / Lightning', 'color' => '#6d4b9e', 'text' => '#ffffff'],
        'windy' => ['number' => 6, 'label' => 'Typhoon / Dangerous Winds', 'color' => '#11166B', 'text' => '#ffffff'],
    ];
    $weatherKey = static function ($condition) use ($weatherPalette) {
        if (!is_string($condition) || trim($condition) === '') return null;
        $condition = trim($condition);
        $key = strtolower(str_replace(' ', '_', $condition));
        if (isset($weatherPalette[$key])) return $key;
        foreach ($weatherPalette as $id => $option) {
            if (strcasecmp($condition, $option['label']) === 0) return $id;
        }
        return null;
    };
    $weatherLabel = static function ($condition) use ($weatherKey, $weatherPalette, $display) {
        $key = $weatherKey($condition);
        return $key !== null ? $weatherPalette[$key]['label'] : $display($condition);
    };
    $hourRows = [];
    foreach ($weather as $row) {
        $hour = $row['hour'] ?? null;
        if (is_int($hour) && $hour >= 0 && $hour <= 23) {
            $hourRows[$hour] = $row;
        } elseif (is_string($hour) && preg_match('/^(?:[01]?[0-9]|2[0-3])(?::00)?$/D', $hour)) {
            $hourRows[(int) explode(':', $hour)[0]] = $row;
        }
    }
    // The UI derives the operating window from the saved hourly rows.
    $weatherFrom = $hourRows ? min(array_keys($hourRows)) : 5;
    $weatherTo = $hourRows ? max(array_keys($hourRows)) : 20;
    $weatherRecorded = count(array_filter($hourRows, static fn ($row) =>
        is_string($row['condition'] ?? null) && trim($row['condition']) !== ''));
    $weatherWindow = $weatherTo - $weatherFrom + 1;
    $xy = static function ($radius, $angle) {
        $rad = deg2rad($angle);
        return [160 + $radius * cos($rad), 160 + $radius * sin($rad)];
    };
    $wheel = '<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280" viewBox="20 20 280 280">';
    $wheel .= '<circle cx="160" cy="160" r="121" fill="#ffffff" stroke="#11166B" stroke-width="2"/>';
    $labels = '';
    for ($h = 0; $h < 24; $h++) {
        $slot = $h % 12;
        $inner = $h < 12 ? 39 : 82;
        $outer = $h < 12 ? 77 : 120;
        $labelRadius = $h < 12 ? 58 : 101;
        $a = $slot * 30 - 105;
        $b = $slot * 30 - 75;
        [$x1, $y1] = $xy($outer, $a); [$x2, $y2] = $xy($outer, $b);
        [$x3, $y3] = $xy($inner, $b); [$x4, $y4] = $xy($inner, $a);
        $row = $hourRows[$h] ?? [];
        $key = $weatherKey($row['condition'] ?? null);
        $option = $key !== null ? $weatherPalette[$key] : null;
        $enabled = $h >= $weatherFrom && $h <= $weatherTo;
        $fill = $option['color'] ?? ($enabled ? '#ffffff' : '#f4f4f5');
        $wheel .= sprintf('<path d="M %.3F %.3F A%d %d 0 0 1 %.3F %.3F L%.3F %.3F A%d %d 0 0 0 %.3F %.3F Z" fill="%s" stroke="#94a3b8" stroke-width="1"/>',
            $x1, $y1, $outer, $outer, $x2, $y2, $x3, $y3, $inner, $inner, $x4, $y4, $fill);
        [$tx, $ty] = $xy($labelRadius, $slot * 30 - 90);
        $labelColor = $option['text'] ?? ($enabled ? '#11166B' : '#71717a');
        $labels .= sprintf('<text x="%.3F" y="%.3F" font-size="10" font-weight="bold" font-family="DejaVu Sans" text-anchor="middle" fill="%s">%02d</text>',
            $tx, $ty + 3, $labelColor, $h);
        if (in_array($row['interrupted'] ?? null, ['Yes', true, 1, '1'], true)) {
            $labels .= sprintf('<circle cx="%.3F" cy="%.3F" r="3.5" fill="#dc2626" stroke="#ffffff" stroke-width="1"/>', $tx + 7, $ty - 7);
        }
    }
    $wheel .= '<circle cx="160" cy="160" r="36" fill="#ffffff" stroke="#94a3b8" stroke-width="1"/>';
    $wheel .= $labels.'<circle cx="160" cy="160" r="3" fill="#11166B"/></svg>';
    $weatherImage = 'data:image/svg+xml;base64,'.base64_encode($wheel);
    $projectFields = [
        'Project code' => $project['project_code'] ?? null,
        'Project name' => $project['project_name'] ?? null,
        'Client' => $project['client_name'] ?? null,
        'Branch' => $project['client_branch'] ?? null,
        'Job type' => $project['job_type'] ?? null,
        'Site type' => $project['site_type'] ?? null,
        'System type' => $project['system_type'] ?? null,
        'Deployment' => $project['deployment_code'] ?? null,
        'Report date' => $report['report_date'] ?? null,
        'Work period' => $time($report['start_time'] ?? null).' – '.$time($report['end_time'] ?? null),
        'Assigned foreman' => $report['foreman_name'] ?? null,
        'Filed by' => $report['created_by'] ?? null,
    ];
@endphp

@push('styles')
<style>
    .report-note { white-space: pre-wrap; word-wrap: break-word; line-height: 1.5; }
    .report-block { margin-bottom: 3mm; }
    .sr-field { margin-bottom: 2mm; }
    .sr-label { font-size: 8pt; color: #566474; font-weight: bold; margin-bottom: 0.7mm; page-break-after: avoid; }
    .sr-card { border: .6pt solid #e2e6eb; margin-bottom: 2.5mm; padding: 2.5mm 3mm; }
    .sr-card-title { font-size: 10pt; font-weight: bold; color: #11166b; margin-bottom: 1.4mm; page-break-after: avoid; }
    .sr-state { font-weight: bold; font-size: 9pt; }
    .sr-photo-table { width: 100%; table-layout: fixed; border-collapse: collapse; }
    .sr-photo-table td { width: 50%; vertical-align: top; padding: 1.5mm; }
    .sr-photo-frame { border: .55pt solid #e2e6eb; padding: 2mm; text-align: center; }
    .sr-photo-frame img { max-width: 100%; max-height: 62mm; width: auto; height: auto; }
    .sr-photo-title { font-size: 8.3pt; font-weight: bold; word-wrap: break-word; text-align: left; margin: 1mm 0; }
    .sr-legend { font-size: 8.4pt; margin-bottom: 1.1mm; }
    .sr-muted-line { color: #566474; font-size: 8pt; margin-top: 1mm; }
    .sr-rule { border-bottom: .55pt solid #e2e6eb; padding-bottom: 2mm; margin-bottom: 2mm; }
    .sr-status { margin: 0 0 4mm; padding: 2.5mm 3mm; border-left: 2pt solid #11166b; background: #f4f6f8; }
    .sr-status-warning { border-left-color: #97600c; background: #fff8e9; }
</style>
@endpush

@section('content')
<div class="sr-status {{ $is_approved ? '' : 'sr-status-warning' }}">
    <div class="sr-state {{ $is_approved ? 'status-success' : 'status-warning' }}">{{ $report['status'] }}</div>
    <div class="note">
        {{ $internal ? 'Internal record' : 'Client copy' }} · {{ $report['reference_number'] }} · Revision {{ $report['revision'] }}
        @if(!$is_approved) — Not PM-approved; do not treat as a final acceptance record. @endif
    </div>
</div>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Operational summary</h2>
    <table class="metrics">
        <tr>
            <td class="metric" style="width: 34%">
                <div class="metric-label">Crew present / assigned</div>
                <div class="metric-value">{{ $summary['crew_attended'] }}/{{ $summary['crew_assigned'] }}</div>
                <div class="metric-detail">{{ $summary['attendance_recorded'] }} attendance records marked</div>
            </td>
            @if($is_daily)
                <td class="metric" style="width: 33%">
                    <div class="metric-label">Activities recorded</div>
                    <div class="metric-value">{{ $summary['activities_recorded'] }}</div>
                    <div class="metric-detail">Actual report activity entries</div>
                </td>
            @else
                <td class="metric" style="width: 33%">
                    <div class="metric-label">Readings recorded</div>
                    <div class="metric-value">{{ $summary['readings_recorded'] }}/{{ $summary['readings_total'] }}</div>
                    <div class="metric-detail">After-service measurements</div>
                </td>
            @endif
            <td class="metric" style="width: 33%">
                <div class="metric-label">Photo evidence</div>
                <div class="metric-value">{{ $summary['photos_recorded'] }}</div>
                <div class="metric-detail">Captured attachment references</div>
            </td>
        </tr>
    </table>
    <div class="sr-card">
        <div class="sr-label">Overall service outcome</div>
        <div class="sr-state {{ $tone($outcome['overall_outcome'] ?? null) }}">{{ $display($outcome['overall_outcome'] ?? null) }}</div>
    </div>
    @if(!$is_daily)
        <table class="field-grid">
            <tr>
                <td><p class="field-label">Tests answered</p><p class="field-value">{{ $summary['tests_recorded'] }}/{{ $summary['tests_total'] }}</p></td>
                <td><p class="field-label">Thermal components recorded</p><p class="field-value">{{ $summary['thermal_components'] }}</p></td>
            </tr>
        </table>
    @endif
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Project and service details</h2>
    <table class="field-grid">
        @foreach(array_chunk($projectFields, 2, true) as $row)
            <tr>
                @foreach($row as $label => $value)
                    <td style="width: 50%"><p class="field-label">{{ $label }}</p><p class="field-value">{{ $display($value) }}</p></td>
                @endforeach
                @if(count($row) === 1)<td></td>@endif
            </tr>
        @endforeach
        <tr><td colspan="2"><p class="field-label">Site address</p><p class="field-value">{{ $display($project['site_address'] ?? null) }}</p></td></tr>
        <tr><td colspan="2"><p class="field-label">Service location</p><p class="field-value">{{ $display($report['location'] ?? null) }}</p></td></tr>
    </table>
    @if(count($system_information))
        <h3 class="subheading">System information</h3>
        <table class="field-grid">
            @foreach(array_chunk([
                'PV capacity' => $system_information['pv_capacity'] ?? null,
                'PV modules' => $system_information['pv_modules'] ?? null,
                'Inverter' => $system_information['inverter'] ?? null,
                'Serial number' => $system_information['serial_number'] ?? null,
                'Battery / BESS' => $system_information['battery'] ?? null,
                'Monitoring' => $system_information['monitoring'] ?? null,
                'System status' => $system_information['system_status'] ?? null,
            ], 2, true) as $row)
                <tr>
                    @foreach($row as $label => $value)
                        <td style="width: 50%"><p class="field-label">{{ $label }}</p><p class="field-value">{{ $display($value) }}</p></td>
                    @endforeach
                    @if(count($row) === 1)<td></td>@endif
                </tr>
            @endforeach
        </table>
    @endif
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Crew and attendance</h2>
    <table class="data-table compact">
        <thead><tr>
            <th style="width: 42%">Worker @if($internal)/ ID @endif</th>
            <th style="width: 34%">Position / company</th>
            <th style="width: 24%">Attendance</th>
        </tr></thead>
        <tbody>
            @forelse($crew as $person)
                <tr>
                    <td><span class="strong">{{ $display($person['name']) }}</span>@if($internal && filled($person['worker_code']))<p class="note">{{ $person['worker_code'] }}</p>@endif</td>
                    <td>{{ $display($person['position']) }}@if(filled($person['company']))<p class="note">{{ $person['company'] }}</p>@endif</td>
                    <td class="{{ $tone($person['attendance_status']) }}">{{ $display($person['attendance_status']) }}</td>
                </tr>
            @empty
                <tr><td colspan="3" class="missing">No assigned crew recorded.</td></tr>
            @endforelse
        </tbody>
    </table>
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Site check and weather</h2>
    <h3 class="subheading">Site condition assessment</h3>
    @foreach($site_checks as $row)
        <div class="sr-rule">
            <table class="field-grid"><tr>
                <td style="width: 65%"><span class="strong">{{ $row['label'] }}</span></td>
                <td style="width: 35%" class="{{ $tone($row['status']) }}">{{ $display($row['status']) }}</td>
            </tr></table>
            @if(filled($row['finding']))<div class="report-note">{{ $row['finding'] }}</div>@endif
        </div>
    @endforeach
    <h3 class="subheading">Hourly weather</h3>
    <table class="weather-layout avoid-break">
        <tr>
            <td style="width: 54%; text-align: center;">
                <img src="{{ $weatherImage }}" alt="24-hour weather wheel: inner AM, outer PM" style="width: 76mm; height: 76mm;">
                <div class="sr-muted-line"><strong>AM</strong> inner &nbsp; <strong>PM</strong> outer &nbsp; {{ $weatherRecorded }}/{{ $weatherWindow }} recorded</div>
            </td>
            <td style="width: 46%">
                @foreach($weatherPalette as $option)
                    <div class="sr-legend"><span style="display: inline-block; width: 4.5mm; height: 4.5mm; line-height: 4.5mm; text-align: center; font-size: 8pt; font-weight: bold; margin-right: 1.5mm; background-color: {{ $option['color'] }}; color: {{ $option['text'] }};">{{ $option['number'] }}</span>{{ $option['label'] }}</div>
                @endforeach
                <div class="sr-legend"><span style="display: inline-block; color: #dc2626; font-size: 11pt; margin-right: 1.5mm;">&#9679;</span>Work interrupted</div>
                <p class="note">24-hour clock. White: not recorded. Gray: outside operating hours. Unrecognized legacy conditions are listed in the table, not assigned a weather color.</p>
            </td>
        </tr>
    </table>
    @if(count($weather))
        <table class="data-table compact">
            <thead><tr><th style="width: 14%">Hour</th><th style="width: 28%">Condition</th><th style="width: 20%">Interrupted</th><th style="width: 38%">Remarks</th></tr></thead>
            <tbody>
                @foreach($weather as $row)
                    <tr><td>{{ $display($row['hour']) }}</td><td>{{ $weatherLabel($row['condition'] ?? null) }}</td><td class="{{ ($row['interrupted'] ?? null) === 'Yes' ? 'status-danger' : '' }}">{{ $display($row['interrupted']) }}</td><td>{{ $display($row['remarks']) }}</td></tr>
                @endforeach
            </tbody>
        </table>
    @else
        <p class="missing">No weather hours recorded.</p>
    @endif
</section>

@if($is_daily)
<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Activities and accomplishments</h2>
    @forelse($activities as $activity)
        <div class="report-block">
            <div class="sr-card-title">{{ $loop->iteration }}. {{ $display($activity['activity_name'] ?? null) }}</div>
            @if(isset($activity['quantity']) || filled($activity['unit'] ?? null))
                <div class="sr-muted-line">Quantity: {{ $display($activity['quantity'] ?? null) }} {{ $activity['unit'] ?? '' }}</div>
            @endif
            @foreach(['description'=>'Description', 'accomplishment'=>'Accomplishment', 'remarks'=>'Remarks'] as $key => $label)
                @if(filled($activity[$key] ?? null))
                    <div class="sr-field"><div class="sr-label">{{ $label }}</div><div class="report-note">{{ $activity[$key] }}</div></div>
                @endif
            @endforeach
        </div>
    @empty
        <p class="missing">No activities recorded.</p>
    @endforelse
</section>

@if(is_array($progress))
<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Installation progress</h2>
    @if(array_key_exists('updated_cumulative', $progress))
        <table class="metrics"><tr>
            <td class="metric"><div class="metric-label">Previous cumulative</div><div class="metric-value">{{ $pct($progress['previous_cumulative'] ?? null) }}</div></td>
            <td class="metric"><div class="metric-label">Planned today</div><div class="metric-value">{{ $pct($progress['planned_today'] ?? null) }}</div></td>
            <td class="metric"><div class="metric-label">Actual today</div><div class="metric-value">{{ $pct($progress['actual_today'] ?? null) }}</div></td>
            <td class="metric"><div class="metric-label">Updated cumulative</div><div class="metric-value">{{ $pct($progress['updated_cumulative'] ?? null) }}</div></td>
        </tr></table>
        <p class="note">Weighted daily increments captured at submission. Daily target achievement: {{ $pct($progress['daily_target_achievement'] ?? null) }}. This is the report's recorded baseline, not a live Gantt recalculation.</p>
    @else
        <p class="note">Draft progress entries. Only values saved for this revision are shown; cumulative totals are not yet verified.</p>
    @endif
    <table class="data-table compact">
        <thead><tr><th style="width: 44%">Planned activity / dates</th><th style="width: 16%" class="number">Weight</th><th style="width: 20%" class="number">Planned today</th><th style="width: 20%" class="number">Actual today</th></tr></thead>
        <tbody>
            @forelse($progress['activities'] ?? [] as $activity)
                <tr>
                    <td>{{ $display($activity['name'] ?? null) }}<p class="note">{{ $display($activity['planned_start_date'] ?? null) }} – {{ $display($activity['planned_end_date'] ?? null) }}</p></td>
                    <td class="number">{{ $pct($activity['weight'] ?? null) }}</td><td class="number">{{ $pct($activity['planned_percent'] ?? null) }}</td><td class="number">{{ $pct($activity['actual_percent'] ?? null) }}</td>
                </tr>
            @empty
                <tr><td colspan="4" class="missing">No planned activities recorded for this revision.</td></tr>
            @endforelse
        </tbody>
    </table>
</section>
@endif
@endif

@if($technical_visible)
<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Technical readings</h2>
    @if(!$technical_required)<p class="note">Optional for this daily report. Unrecorded measurements are not zero readings.</p>@endif
    <table class="data-table compact">
        <thead><tr><th style="width: 42%">Measurement</th><th style="width: 12%">Unit</th><th style="width: 23%" class="number">Before</th><th style="width: 23%" class="number">After</th></tr></thead>
        <tbody>
            @foreach($readings as $row)
                <tr><td>{{ $row['label'] }}</td><td>{{ $row['unit'] }}</td><td class="number">{{ $display($row['before']) }}</td><td class="number">{{ $display($row['after']) }}</td></tr>
            @endforeach
        </tbody>
    </table>
    @foreach($readings as $row)
        @if(filled($row['interpretation']))
            <div class="sr-field"><div class="sr-label">{{ $row['label'] }} — Interpretation</div><div class="report-note">{{ $row['interpretation'] }}</div></div>
        @endif
    @endforeach
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Functional tests</h2>
    @foreach($tests as $row)
        <div class="sr-rule">
            <table class="field-grid"><tr><td style="width: 65%"><span class="strong">{{ $row['label'] }}</span></td><td style="width: 35%" class="{{ $tone($row['result']) }}">{{ $display($row['result']) }}</td></tr></table>
            @if(filled($row['observation']))<div class="report-note">{{ $row['observation'] }}</div>@endif
        </div>
    @endforeach
    @if(collect($tests)->contains(fn ($row) => strtolower((string) ($row['result'] ?? '')) === 'fail'))
        <div class="callout callout-danger"><div class="callout-title">Failed test recorded</div><p>See the recorded observations and outcome. A PM approval is not evidence that a failed technical test passed.</p></div>
    @endif
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Thermal scan</h2>
    <table class="field-grid"><tr><td><p class="field-label">Ambient temperature</p><p class="field-value">{{ $display($thermal_scan['ambient_temperature'] ?? null) }} @if(isset($thermal_scan['ambient_temperature']))°C @endif</p></td></tr></table>
    @forelse($thermal_scan['components'] ?? [] as $component)
        <div class="sr-rule">
            <table class="field-grid"><tr><td style="width: 65%">{{ $display($component['component'] ?? null) }}</td><td style="width: 35%" class="number">{{ $display($component['temperature'] ?? null) }} @if(isset($component['temperature']))°C @endif</td></tr></table>
            @if(filled($component['observation'] ?? null))<div class="report-note">{{ $component['observation'] }}</div>@endif
        </div>
    @empty
        <p class="missing">No component temperatures recorded.</p>
    @endforelse
</section>
@endif

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Outcome and recommendations</h2>
    <div class="sr-card">
        <p class="sr-label">Service outcome</p><p class="sr-state {{ $tone($outcome['overall_outcome'] ?? null) }}">{{ $display($outcome['overall_outcome'] ?? null) }}</p>
    </div>
    @foreach(['findings'=>'Findings', 'recommendations'=>'Recommendations', 'follow_up_actions'=>'Follow-up actions', 'follow_up_date'=>'Follow-up date'] as $key=>$label)
        <div class="sr-field"><div class="sr-label">{{ $label }}</div><div class="report-note">{{ $display($outcome[$key] ?? null) }}</div></div>
    @endforeach
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Photographic and document evidence</h2>
    @if(count($photos))
        @foreach(array_chunk($photos, 2) as $pair)
            <table class="sr-photo-table">
                <tr>
                    @foreach($pair as $image)
                        <td>
                            <div class="sr-photo-frame">
                                @if($image['image_data'])
                                    <img src="{{ $image['image_data'] }}" alt="Recorded photo">
                                @else
                                    <p class="note" style="padding: 10mm 1mm;">{{ $image['image_note'] ?? 'Preview unavailable.' }}</p>
                                @endif
                                <p class="sr-photo-title">{{ $display($image['name'] ?? null) }}</p>
                            </div>
                        </td>
                    @endforeach
                    @if(count($pair) === 1)<td></td>@endif
                </tr>
            </table>
            @foreach($pair as $image)
                <div class="sr-field"><div class="sr-label">{{ $display($image['name'] ?? null) }} — Caption</div><div class="report-note">{{ $display($image['caption'] ?? null) }}</div>
                    @if(filled($image['captured_at']))<p class="note">Captured: {{ $image['captured_at'] }}</p>@endif
                    @if($internal && $image['compressed'])<p class="note">Stored photograph compressed under the authorized retention procedure.</p>@endif
                </div>
            @endforeach
        @endforeach
    @else
        <p class="missing">No photographs recorded.</p>
    @endif
    @if(count($documents))
        <h3 class="subheading">Supporting documents</h3>
        @foreach($documents as $supportingDocument)
            <div class="sr-rule"><p class="strong">{{ $display($supportingDocument['name']) }}</p><p class="report-note">{{ $display($supportingDocument['caption']) }}</p></div>
        @endforeach
        <p class="note">Supporting documents are listed, not embedded in this PDF.</p>
    @endif
</section>

<section class="report-section">
    <h2 class="section-heading"><span class="section-number">{{ sprintf('%02d', ++$section) }}</span>Sign-off and PM review</h2>
    @if(!$include_signatures)
        <p class="note">Signature images intentionally excluded from this copy. Recorded names and acknowledgment states remain visible.</p>
    @endif
    <table class="signature-grid">
        <tr>
            @foreach($sign_off as $person)
                <td>
                    @if($include_signatures)
                        <div class="signature-box">
                            @if($person['signature_image'])
                                <img class="signature-image" src="{{ $person['signature_image'] }}" alt="Recorded signature">
                            @else
                                <p class="note">{{ $person['signature_note'] ?? 'No signature image recorded' }}</p>
                            @endif
                        </div>
                    @endif
                    <div class="signature-name">{{ $display($person['name']) }}</div>
                    <div class="signature-role">{{ $person['label'] }}</div>
                    <div class="signature-date">{{ $display($person['designation']) }}</div>
                    <div class="{{ $person['confirmed'] ? 'status-success' : 'status-warning' }}" style="font-size: 8pt; margin-top: 1mm;">{{ $person['confirmed'] ? 'Acknowledged' : 'Unconfirmed' }}</div>
                </td>
            @endforeach
        </tr>
    </table>

    <table class="field-grid" style="margin-top: 4mm;">
        <tr><td><p class="field-label">PM review status</p><p class="field-value">{{ $review['status'] }}</p></td><td><p class="field-label">Reviewed by</p><p class="field-value">{{ $display($review['reviewer']) }}</p></td></tr>
        <tr><td><p class="field-label">Submitted (PHT)</p><p class="field-value">{{ $display($review['submitted_at']) }}</p></td><td><p class="field-label">Approved (PHT)</p><p class="field-value">{{ $display($review['approved_at']) }}</p></td></tr>
    </table>
    @if($internal && filled($review['review_note']))
        <div class="sr-field"><div class="sr-label">Internal review note</div><div class="report-note">{{ $review['review_note'] }}</div></div>
    @endif
    @if($internal && count($review['history']))
        <h3 class="subheading">Revision history</h3>
        @foreach($review['history'] as $event)
            <div class="sr-rule">
                <p class="strong">{{ $event['action'] }} · Revision {{ $event['revision'] }}</p>
                <p class="note">{{ $display($event['actor']) }} · {{ $display($event['occurred_at']) }} PHT</p>
                @if(filled($event['remarks']))<div class="report-note">{{ $event['remarks'] }}</div>@endif
            </div>
        @endforeach
    @endif
</section>
@endsection
