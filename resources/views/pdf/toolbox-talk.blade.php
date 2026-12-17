@extends('pdf.layouts.corporate')

{{--
    This view receives prepared data from a server-side report mapper.

    $document: title, reference, subtitle, footer
    $report:
      session: project, client_venue, category_session, start_time,
               department_gps, conducted_by
      metrics: list of {label, value, detail, tone}
      safety_restriction: string|null
      topics: list of strings
      summary: list of {label, result}
      attendance: list of {name_id, company_role, fitness, ppe, ppe_tone}
      hazards: list of {hazard, control}
      ppe_summary: string|null
      ppe: list of {item, worker, status, tone}
      permits: list of {permit, status, detail, tone}
      corrective_actions: list of {worker, item, resolution, observation,
                                      action, tone}
      emergency: list of {label, value}
      photos: list of {caption, image}
      signoff_summary: string|null
      signatures: list of {name, role, signed_at, image}
      include_signatures: bool
      signature_note: string|null
      accountability: list of {label, value}
      history: list of {time, action, actor, note}

    Only the mapper may supply image data URIs; no external images are fetched.
    Values are never inferred from missing data.
--}}

@php
    $report = $report ?? [];
    $session = $report['session'] ?? [];

    $display = static function ($value): string {
        if ($value === null || $value === '') {
            return 'Not recorded';
        }

        if (is_bool($value)) {
            return $value ? 'Yes' : 'No';
        }

        return is_scalar($value) ? (string) $value : 'Not recorded';
    };

    $tone = static function ($value): string {
        return in_array($value, ['success', 'warning', 'danger', 'info', 'neutral'], true)
            ? $value
            : 'neutral';
    };

    $image = static function ($value): ?string {
        if (!is_string($value)) {
            return null;
        }

        return preg_match('/\Adata:image\/(?:png|jpeg);base64,[A-Za-z0-9+\/=]+\z/', $value)
            ? $value
            : null;
    };

    $fields = [
        ['Project', $session['project'] ?? null],
        ['Client / Venue', $session['client_venue'] ?? null],
        ['Category / session', $session['category_session'] ?? null],
        ['Start time', $session['start_time'] ?? null],
        ['Department / GPS', $session['department_gps'] ?? null],
        ['Conducted by', $session['conducted_by'] ?? null],
    ];

    $metrics = array_values($report['metrics'] ?? []);
    $attendance = array_values($report['attendance'] ?? []);
    $hazards = array_values($report['hazards'] ?? []);
    $ppe = array_values($report['ppe'] ?? []);
    $permits = array_values($report['permits'] ?? []);
    $actions = array_values($report['corrective_actions'] ?? []);
    $emergency = array_values($report['emergency'] ?? []);
    $photos = array_values($report['photos'] ?? []);
    $signatures = array_values($report['signatures'] ?? []);
    $includeSignatures = ($report['include_signatures'] ?? false) === true;
    $accountability = array_values($report['accountability'] ?? []);
    $history = array_values($report['history'] ?? []);
@endphp

@section('content')
    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">01</span>Session details
        </h2>

        <table class="field-grid">
            @foreach (array_chunk($fields, 2) as $row)
                <tr>
                    @foreach ($row as [$label, $value])
                        <td style="width: 50%;">
                            <div class="field-label">{{ $label }}</div>
                            <div class="field-value">{{ $display($value) }}</div>
                        </td>
                    @endforeach
                </tr>
            @endforeach
        </table>
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">02</span>Safety briefing summary
        </h2>

        @foreach (array_chunk($metrics, 4) as $metricRow)
            <table class="metrics">
                <tr>
                    @foreach ($metricRow as $metric)
                        <td class="metric {{ $tone($metric['tone'] ?? null) }}"
                            style="width: {{ 100 / count($metricRow) }}%;">
                            <div class="metric-label">{{ $display($metric['label'] ?? null) }}</div>
                            <div class="metric-value">{{ $display($metric['value'] ?? null) }}</div>
                            <div class="metric-detail">{{ $metric['detail'] ?? '' }}</div>
                        </td>
                    @endforeach
                </tr>
            </table>
        @endforeach

        @if (filled($report['safety_restriction'] ?? null))
            <div class="callout callout-danger">
                <div class="callout-title">Safety restriction</div>
                <p>{{ $report['safety_restriction'] }}</p>
            </div>
        @endif

        <h3 class="subheading">Safety topics discussed</h3>
        @forelse ($report['topics'] ?? [] as $topic)
            <p>{{ $display($topic) }}</p>
        @empty
            <p class="muted">Not recorded</p>
        @endforelse

        <table class="data-table">
            <thead>
                <tr>
                    <th style="width: 27%;">Safety area</th>
                    <th>Recorded result</th>
                </tr>
            </thead>
            <tbody>
                @forelse ($report['summary'] ?? [] as $row)
                    <tr>
                        <td class="strong">{{ $display($row['label'] ?? null) }}</td>
                        <td>{{ $display($row['result'] ?? null) }}</td>
                    </tr>
                @empty
                    <tr><td colspan="2" class="muted">Not recorded</td></tr>
                @endforelse
            </tbody>
        </table>
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">03</span>Attendance
        </h2>

        <table class="data-table compact">
            <thead>
                <tr>
                    <th style="width: 32%;">Name / ID</th>
                    <th style="width: 27%;">Company / role</th>
                    <th style="width: 21%;">Attendance / acknowledgment</th>
                    <th>PPE</th>
                </tr>
            </thead>
            <tbody>
                @forelse ($attendance as $person)
                    <tr>
                        <td>{{ $display($person['name_id'] ?? null) }}</td>
                        <td>{{ $display($person['company_role'] ?? null) }}</td>
                        <td>{{ $display($person['fitness'] ?? null) }}</td>
                        <td class="strong status-{{ $tone($person['ppe_tone'] ?? null) }}">
                            {{ $display($person['ppe'] ?? null) }}
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="4" class="muted">No attendance records.</td></tr>
                @endforelse
            </tbody>
        </table>
    </section>

    <div class="report-heading page-break-before">
        <h1>Hazards &amp; PPE assessment</h1>
        <p class="report-subtitle">{{ $document['reference'] ?? '' }} / Safety assessment</p>
    </div>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">04</span>Hazards and control measures
        </h2>

        <table class="data-table compact">
            <thead>
                <tr>
                    <th style="width: 43%;">Hazard</th>
                    <th>Control measure</th>
                </tr>
            </thead>
            <tbody>
                @forelse ($hazards as $hazard)
                    <tr>
                        <td>{{ $display($hazard['hazard'] ?? null) }}</td>
                        <td>{{ $display($hazard['control'] ?? null) }}</td>
                    </tr>
                @empty
                    <tr><td colspan="2" class="muted">No hazard assessment recorded.</td></tr>
                @endforelse
            </tbody>
        </table>
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">05</span>PPE assessment
        </h2>

        @if (filled($report['ppe_summary'] ?? null))
            <p class="note">{{ $report['ppe_summary'] }}</p>
        @endif

        <table class="data-table compact">
            <thead>
                <tr>
                    <th style="width: 46%;">PPE item</th>
                    <th style="width: 29%;">Worker</th>
                    <th>Recorded result</th>
                </tr>
            </thead>
            <tbody>
                @forelse ($ppe as $item)
                    <tr>
                        <td>{{ $display($item['item'] ?? null) }}</td>
                        <td>{{ $display($item['worker'] ?? null) }}</td>
                        <td class="strong status-{{ $tone($item['tone'] ?? null) }}">
                            {{ $item['status'] ?? 'Not assessed' }}
                        </td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="3" class="muted">No PPE assessment recorded. Compliance has not been established.</td>
                    </tr>
                @endforelse
            </tbody>
        </table>

        @if (count($permits))
            <h3 class="subheading">Permits to work</h3>

            <table class="data-table compact">
                <thead>
                    <tr>
                        <th style="width: 35%;">Permit</th>
                        <th style="width: 25%;">Status</th>
                        <th>Details</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($permits as $permit)
                        <tr>
                            <td>{{ $display($permit['permit'] ?? null) }}</td>
                            <td class="status-{{ $tone($permit['tone'] ?? null) }}">
                                {{ $display($permit['status'] ?? null) }}
                            </td>
                            <td>{{ $display($permit['detail'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">06</span>Corrective actions
        </h2>

        @forelse ($actions as $action)
            <div class="avoid-break">
                <table class="field-grid">
                    <tr>
                        <td style="width: 50%;">
                            <div class="field-label">Worker / PPE</div>
                            <div class="field-value">
                                {{ $display($action['worker'] ?? null) }} /
                                {{ $display($action['item'] ?? null) }}
                            </div>
                        </td>
                        <td>
                            <div class="field-label">Resolution</div>
                            <div class="field-value strong status-{{ $tone($action['tone'] ?? null) }}">
                                {{ $display($action['resolution'] ?? null) }}
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td>
                            <div class="field-label">Observation</div>
                            <div class="field-value">{{ $display($action['observation'] ?? null) }}</div>
                        </td>
                        <td>
                            <div class="field-label">Corrective action</div>
                            <div class="field-value">{{ $display($action['action'] ?? null) }}</div>
                        </td>
                    </tr>
                </table>
            </div>
        @empty
            <p class="muted">No corrective action records.</p>
        @endforelse
    </section>

    <div class="report-heading page-break-before">
        <h1>Evidence, sign-off &amp; review</h1>
        <p class="report-subtitle">
            {{ $document['reference'] ?? '' }} / Supporting safety records
        </p>
    </div>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">07</span>Emergency information
        </h2>

        @if (count($emergency))
            <table class="field-grid">
                @foreach (array_chunk($emergency, 2) as $row)
                    <tr>
                        @foreach ($row as $field)
                            <td style="width: 50%;">
                                <div class="field-label">{{ $display($field['label'] ?? null) }}</div>
                                <div class="field-value">{{ $display($field['value'] ?? null) }}</div>
                            </td>
                        @endforeach
                        @if (count($row) === 1)
                            <td></td>
                        @endif
                    </tr>
                @endforeach
            </table>
        @else
            <p class="muted">Emergency information not recorded.</p>
        @endif
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">08</span>Photographic documentation
        </h2>

        @forelse ($photos as $photo)
            @php($photoImage = $image($photo['image'] ?? null))
            <div class="photo-block">
                <table class="field-grid">
                    <tr>
                        <td style="width: 46%; border-bottom: 0;">
                            @if ($photoImage)
                                <img src="{{ $photoImage }}" alt="Photographic evidence"
                                     class="photo-image" style="max-height: 52mm;">
                            @else
                                <p class="muted">Image unavailable.</p>
                            @endif
                        </td>
                        <td style="border-bottom: 0;">
                            <p class="strong">
                                Photo {{ str_pad((string) ($loop->index + 1), 2, '0', STR_PAD_LEFT) }}
                            </p>
                            <p>{{ $display($photo['caption'] ?? null) }}</p>
                        </td>
                    </tr>
                </table>
            </div>
        @empty
            <p class="muted">No photographic evidence attached.</p>
        @endforelse
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">09</span>Acceptance and sign-off
        </h2>

        <p class="note">{{ $display($report['signoff_summary'] ?? null) }}</p>

        @forelse (array_chunk($signatures, 3) as $row)
            <table class="signature-grid">
                <tr>
                    @foreach ($row as $signature)
                        @php($signatureImage = $includeSignatures ? $image($signature['image'] ?? null) : null)
                        <td>
                            <div class="signature-box">
                                @if ($signatureImage)
                                    <img src="{{ $signatureImage }}" alt="Signature"
                                         class="signature-image">
                                @elseif ($includeSignatures)
                                    <p class="note">Signature unavailable</p>
                                @else
                                    <p class="note">Signature not included</p>
                                @endif
                            </div>
                            <p class="signature-name">{{ $display($signature['name'] ?? null) }}</p>
                            <p class="signature-role">{{ $display($signature['role'] ?? null) }}</p>
                            <p class="signature-date">
                                Signed: {{ $display($signature['signed_at'] ?? null) }}
                            </p>
                        </td>
                    @endforeach
                    @for ($empty = count($row); $empty < 3; $empty++)
                        <td></td>
                    @endfor
                </tr>
            </table>
        @empty
            <p class="muted">No sign-off records.</p>
        @endforelse

        @if (filled($report['signature_note'] ?? null))
            <p class="note">{{ $report['signature_note'] }}</p>
        @endif
    </section>

    <section class="report-section">
        <h2 class="section-heading">
            <span class="section-number">10</span>Review and accountability
        </h2>

        @if (count($accountability))
            <table class="field-grid">
                @foreach (array_chunk($accountability, 2) as $row)
                    <tr>
                        @foreach ($row as $field)
                            <td style="width: 50%;">
                                <div class="field-label">{{ $display($field['label'] ?? null) }}</div>
                                <div class="field-value">{{ $display($field['value'] ?? null) }}</div>
                            </td>
                        @endforeach
                        @if (count($row) === 1)
                            <td></td>
                        @endif
                    </tr>
                @endforeach
            </table>
        @else
            <p class="muted">Review and accountability information not recorded.</p>
        @endif

        @if (count($history))
            <h3 class="subheading">Revision history</h3>
            <table class="data-table compact">
                <thead>
                    <tr>
                        <th style="width: 23%;">Date / time</th>
                        <th style="width: 21%;">Action</th>
                        <th style="width: 24%;">Performed by</th>
                        <th>Remarks</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($history as $event)
                        <tr>
                            <td>{{ $display($event['time'] ?? null) }}</td>
                            <td>{{ $display($event['action'] ?? null) }}</td>
                            <td>{{ $display($event['actor'] ?? null) }}</td>
                            <td>{{ $display($event['note'] ?? null) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </section>
@endsection
