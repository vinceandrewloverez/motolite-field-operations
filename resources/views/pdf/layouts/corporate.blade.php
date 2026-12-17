{{-- Shared A4 PDF layout for Toolbox Talk and Service Reports.
     The child template supplies the report-specific content and metadata.
     Page numbers are added by the PDF rendering service after rendering. --}}
@php
    $document = $document ?? [];
    $brandPath = public_path('images/reports/motolite-energy-solutions.png');
    $brandBytes = is_readable($brandPath) ? file_get_contents($brandPath) : false;
    $brandImage = $brandBytes !== false
        ? 'data:image/png;base64,'.base64_encode($brandBytes)
        : null;

    $documentTitle = $document['title'] ?? 'Field Operations Report';
    $documentReference = $document['reference'] ?? '';
    $documentSubtitle = $document['subtitle'] ?? '';
    $documentFooter = $document['footer'] ?? '';
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>{{ $documentTitle }}</title>

    <style>
@@page {
    size: A4 portrait;
    margin: 26mm 15mm 19mm !important;
}

        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #232d38;
            font-size: 9.25pt;
            line-height: 1.42;
        }

        /* Running corporate header and footer. */
        .document-header {
            position: fixed;
            top: -19mm;
            left: 0;
            right: 0;
            height: 15mm;
            border-bottom: 1.4pt solid #d62432;
        }

        .header-table,
        .footer-table,
        .field-grid,
        .metrics,
        .signature-grid,
        .weather-layout {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
        }

        .header-table td {
            vertical-align: middle;
            padding: 0;
        }

        .brand-logo {
            display: block;
            width: 67mm;
            height: auto;
        }

        .brand-fallback {
            font-size: 13pt;
            font-weight: bold;
            color: #11166b;
        }

        .department {
            text-align: right;
            font-size: 7.5pt;
            color: #566474;
            font-weight: bold;
        }

        .document-footer {
            position: fixed;
            bottom: -13mm;
            left: 0;
            right: 0;
            height: 8mm;
            border-top: .55pt solid #e2e6eb;
            padding-top: 2mm;
        }

        .footer-table td {
            font-size: 7.1pt;
            line-height: 1.35;
            color: #566474;
            vertical-align: top;
            padding: 0;
        }

        /* A small reserved area on the right is for PDF page numbering. */
        .footer-page-space {
            width: 28mm;
            text-align: right;
        }

        .report-heading {
            margin: 0 0 7mm;
            page-break-after: avoid;
        }

        h1, h2, h3, p {
            margin: 0;
        }

        .report-heading h1 {
            font-size: 23pt;
            line-height: 1.15;
            font-weight: bold;
            color: #232d38;
            margin-bottom: 2mm;
        }

        .report-subtitle {
            font-size: 9pt;
            color: #566474;
        }

        /* Numbered sections. Keep headings, not entire tables, together. */
        .report-section {
            margin: 0 0 4mm;
        }

        .section-heading {
            font-size: 12.8pt;
            line-height: 1.3;
            font-weight: bold;
            margin: 3mm 0 2mm;
            page-break-after: avoid;
        }

        .section-number {
            display: inline-block;
            width: 8mm;
            font-size: 10pt;
            color: #d62432;
            vertical-align: baseline;
        }

        .subheading {
            font-size: 10.2pt;
            font-weight: bold;
            margin: 2mm 0;
            page-break-after: avoid;
        }

        /* Record details. Set individual td widths for 2- or 3-column grids. */
        .field-grid td {
            vertical-align: top;
            padding: 2mm 2mm 2mm 1mm;
            border-bottom: .55pt solid #e2e6eb;
            word-wrap: break-word;
        }

        .field-label {
            color: #566474;
            font-size: 8pt;
            margin-bottom: .6mm;
        }

        .field-value {
            color: #232d38;
            font-size: 9.25pt;
        }

        .missing,
        .muted {
            color: #566474;
        }

        /* Report tables use ordinary table layout for DOMPDF compatibility. */
        .data-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            margin: 1mm 0 2mm;
        }

        .data-table thead {
            display: table-header-group;
        }

        .data-table th,
        .data-table td {
            text-align: left;
            vertical-align: top;
            padding: 2.1mm 2.4mm;
            word-wrap: break-word;
        }

        .data-table th {
            font-size: 8.1pt;
            line-height: 1.25;
            font-weight: bold;
            background-color: #f0f2f5;
            color: #566474;
        }

        .data-table td {
            border-bottom: .55pt solid #e2e6eb;
            font-size: 9pt;
        }

        .data-table tbody tr:nth-child(even) td {
            background-color: #fafbfc;
        }

        .data-table tr,
        .field-grid tr {
            page-break-inside: avoid;
        }

        .data-table.compact th,
        .data-table.compact td {
            padding-top: 1.5mm;
            padding-bottom: 1.5mm;
        }

        .number {
            text-align: right !important;
        }

        .strong {
            font-weight: bold;
        }

        /* Actual record metrics only. Never infer completion from missing data. */
        .metrics {
            border-collapse: separate;
            border-spacing: 2mm 0;
            margin: 0 0 3mm;
            page-break-inside: avoid;
        }

        .metric {
            border: .6pt solid #e2e6eb;
            border-left: 2pt solid #11166b;
            padding: 2.2mm 2.5mm;
            vertical-align: top;
            background-color: #ffffff;
        }

        .metric-label {
            font-size: 7.8pt;
            font-weight: bold;
            color: #566474;
        }

        .metric-value {
            font-size: 18pt;
            font-weight: bold;
            line-height: 1.15;
            margin: 1.3mm 0 1mm;
            color: #11166b;
        }

        .metric-detail {
            font-size: 7.6pt;
            color: #566474;
        }

        .metric.success { border-left-color: #167546; }
        .metric.warning { border-left-color: #97600c; }
        .metric.danger  { border-left-color: #d62432; }

        .success .metric-value, .status-success { color: #167546; }
        .warning .metric-value, .status-warning { color: #97600c; }
        .danger .metric-value, .status-danger { color: #d62432; }
        .status-info { color: #11166b; }
        .status-neutral { color: #566474; }

        /* Exceptions and unresolved issues. */
        .callout {
            margin: 2mm 0 3mm;
            padding: 2.5mm 3mm;
            background: #f4f6f8;
            border-left: 2.5pt solid #11166b;
            page-break-inside: avoid;
        }

        .callout-warning {
            background: #fff8e9;
            border-left-color: #97600c;
        }

        .callout-danger {
            background: #fff1f2;
            border-left-color: #d62432;
        }

        .callout-title {
            font-size: 10pt;
            font-weight: bold;
            margin-bottom: 1mm;
        }

        .callout-warning .callout-title { color: #97600c; }
        .callout-danger .callout-title { color: #d62432; }

        .note {
            color: #566474;
            font-size: 8pt;
            margin: 1mm 0 2mm;
            line-height: 1.45;
        }

        /* AM/PM weather wheel: report-specific renderer supplies the image. */
        .weather-layout td {
            vertical-align: middle;
            padding: 1.5mm;
        }

        .weather-wheel {
            max-width: 76mm;
            max-height: 76mm;
            width: auto;
            height: auto;
        }

        .weather-legend {
            font-size: 9pt;
        }

        .legend-swatch {
            display: inline-block;
            width: 3mm;
            height: 3mm;
            border: .4pt solid #aab3bf;
            vertical-align: baseline;
            margin-right: 1.5mm;
        }

        /* Photographic records and signature areas. */
        .photo-block,
        .signature-grid,
        .avoid-break {
            page-break-inside: avoid;
        }

        .photo-image {
            max-width: 100%;
            max-height: 90mm;
            width: auto;
            height: auto;
        }

        .photo-caption {
            font-size: 8pt;
            color: #566474;
            margin: 1mm 0 3mm;
        }

        .signature-grid td {
            width: 33.333%;
            vertical-align: top;
            padding: 0 2mm 0 0;
            word-wrap: break-word;
        }

        .signature-box {
            height: 15mm;
            border-bottom: .55pt solid #aab3bf;
            text-align: center;
        }

        .signature-image {
            max-height: 13mm;
            max-width: 95%;
            height: auto;
            width: auto;
        }

        .signature-name {
            font-size: 9.1pt;
            font-weight: bold;
            margin: 1.5mm 0 .5mm;
        }

        .signature-role {
            font-size: 8.2pt;
        }

        .signature-date {
            font-size: 7.3pt;
            color: #566474;
        }

        /* Reserve manual page breaks for deliberate section starts.
           Large data tables must remain free to paginate naturally. */
        .page-break-before {
            page-break-before: always;
        }

        .page-break-after {
            page-break-after: always;
        }

        .keep-with-next {
            page-break-after: avoid;
        }

        .text-right {
            text-align: right;
        }

        .text-center {
            text-align: center;
        }
    </style>

    @stack('styles')
</head>
<body>
    <header class="document-header">
        <table class="header-table">
            <tr>
                <td style="width: 45%;">
                    @if ($brandImage)
                        <img src="{{ $brandImage }}" class="brand-logo" alt="Motolite Energy Solutions">
                    @else
                        <div class="brand-fallback">MOTOLITE / ENERGY SOLUTIONS</div>
                    @endif
                </td>
                <td class="department">FIELD OPERATIONS / IMPLEMENTATION</td>
            </tr>
        </table>
    </header>

    <footer class="document-footer">
        <table class="footer-table">
            <tr>
                <td>
                    {{ $documentReference }}
                    @if ($documentReference !== '' && $documentFooter !== '')
                        |
                    @endif
                    {{ $documentFooter }}
                </td>
                <td class="footer-page-space"></td>
            </tr>
        </table>
    </footer>

    <main>
        <div class="report-heading">
            <h1>{{ $documentTitle }}</h1>
            @if ($documentSubtitle !== '')
                <p class="report-subtitle">{{ $documentSubtitle }}</p>
            @endif
        </div>

        @yield('content')
    </main>

    @stack('after-content')
</body>
</html>
