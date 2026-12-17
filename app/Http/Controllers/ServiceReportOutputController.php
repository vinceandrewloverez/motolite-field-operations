<?php

namespace App\Http\Controllers;

use App\Models\ServiceReport;
use App\Models\ServiceReportAttachment;
use App\Models\User;
use App\Services\ServiceReportCreationService;
use App\Services\ServiceReportPdfService;
use App\Services\ServiceReportPhotoCompressionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ServiceReportOutputController extends Controller
{
    public function __construct(
        private readonly ServiceReportCreationService $creation,
        private readonly ServiceReportPdfService $pdfService,
        private readonly ServiceReportPhotoCompressionService $compression,
    ) {}

    /**
     * Export a saved report, without changing its status or revision.
     * Both modes are access-controlled. Client copy is not a public URL.
     */
    public function pdf(Request $request, ServiceReport $serviceReport)
    {
        $actor = $this->actor($request, $serviceReport);

        $options = $request->validate([
            'audience' => ['sometimes', Rule::in(['internal', 'client'])],
            'signatures' => ['sometimes', 'boolean'],
            'download' => ['sometimes', 'boolean'],
        ]);

        $audience = $options['audience'] ?? 'internal';
        $signatures = $request->boolean('signatures');
        $pdf = $this->pdfService->render($actor, $serviceReport, $audience, $signatures);

        $reference = trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '-', $serviceReport->reference_number), '.-')
            ?: 'service-report-'.$serviceReport->id;
        $filename = $reference
            .'-rev-'.$serviceReport->revision
            .'-'.$audience
            .($signatures ? '-with-signatures' : '-without-signatures')
            .'.pdf';

        $response = $request->boolean('download')
            ? $pdf->download($filename)
            : $pdf->stream($filename);

        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }

    /**
     * Finalize drawn signatures without ever storing the raw signature images.
     * The data URLs exist only for this request. Only the two completed PDF
     * documents are retained as report attachments.
     */
    public function signedPdf(Request $request, ServiceReport $serviceReport)
    {
        $actor = $this->actor($request, $serviceReport);

        abort_unless(in_array((int) $actor->id, [
            (int) $serviceReport->created_by,
            (int) $serviceReport->foreman_id,
        ], true), 403);

        $roles = array_keys(\App\Services\ServiceReportValidationService::SIGN_OFF_ROLES);
        $rules = [
            'revision' => ['required', 'integer', 'min:1'],
            'signatures' => ['required', 'array:'.implode(',', $roles)],
        ];
        foreach ($roles as $role) {
            $rules['signatures.'.$role] = ['required', 'string', 'max:1500000'];
        }
        $data = $request->validate($rules);

        $serviceReport->refresh();
        if ((int) $data['revision'] !== (int) $serviceReport->revision) {
            throw ValidationException::withMessages([
                'revision' => 'This report changed. Reload it before finalizing signatures.',
            ]);
        }
        if ($serviceReport->status !== ServiceReport::STATUS_SUBMITTED) {
            throw ValidationException::withMessages([
                'service_report' => 'Signatures can be finalized only after the report is submitted and before PM approval.',
            ]);
        }

        foreach ($roles as $role) {
            $entry = $serviceReport->sign_off[$role] ?? [];
            if (! filled($entry['name'] ?? null) || ($entry['confirmed'] ?? false) !== true) {
                throw ValidationException::withMessages([
                    'signatures.'.$role => 'The signer name and acknowledgment must be saved before finalizing the signature.',
                ]);
            }
        }

        $signatures = [];
        foreach ($roles as $role) {
            $signatures[$role] = $this->validatedSignature($data['signatures'][$role], $role);
        }

        $documents = [];
        foreach (['internal', 'client'] as $audience) {
            $pdf = $this->pdfService->render(
                $actor,
                $serviceReport,
                $audience,
                true,
                $signatures,
            );
            $documents[$audience] = $pdf->output();
        }

        DB::transaction(function () use ($actor, $serviceReport, $data, $documents) {
            $report = ServiceReport::query()->lockForUpdate()->findOrFail($serviceReport->id);

            if ((int) $report->revision !== (int) $data['revision']
                || $report->status !== ServiceReport::STATUS_SUBMITTED) {
                throw ValidationException::withMessages([
                    'service_report' => 'The report changed while the signed PDF was being created. Reload and try again.',
                ]);
            }

            $reference = trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '-', $report->reference_number), '.-')
                ?: 'service-report-'.$report->id;
            $directory = 'service-reports/'.$report->id.'/signed-pdfs';

            foreach ($documents as $audience => $contents) {
                $filename = $reference.'-rev-'.$report->revision.'-'.$audience.'-signed.pdf';
                $path = $directory.'/'.$filename;

                if (! Storage::disk('local')->put($path, $contents)) {
                    throw ValidationException::withMessages([
                        'signed_pdf' => 'The finalized signed PDF could not be stored.',
                    ]);
                }

                $attachment = $report->attachments()
                    ->where('attachment_type', ServiceReportAttachment::TYPE_DOCUMENT)
                    ->where('revision', $report->revision)
                    ->where('file_path', $path)
                    ->first() ?? new ServiceReportAttachment();

                $attachment->forceFill([
                    'service_report_id' => $report->id,
                    'attachment_type' => ServiceReportAttachment::TYPE_DOCUMENT,
                    'revision' => $report->revision,
                    'signature_role' => null,
                    'uploaded_by' => $actor->id,
                    'original_filename' => Str::limit($filename, 255, ''),
                    'disk' => 'local',
                    'file_path' => $path,
                    'mime_type' => 'application/pdf',
                    'file_size' => strlen($contents),
                    'caption' => 'Finalized signed '.ucfirst($audience).' PDF',
                    'sort_order' => $attachment->exists
                        ? $attachment->sort_order
                        : ((int) $report->attachments()->max('sort_order') + 1),
                    'image_width' => null,
                    'image_height' => null,
                    'captured_at' => now(),
                    'original_file_size' => null,
                    'is_compressed' => false,
                    'compressed_at' => null,
                    'compressed_by' => null,
                ])->save();
            }
        });

        // Do not log, flash, serialize, or persist $signatures. They are
        // released at the end of this request after being embedded in PDFs.
        unset($signatures, $documents);

        return redirect()->back()->with('success', 'Report submitted and signed PDFs finalized.');
    }

    /**
     * A deliberately confirmed planner action, never an automatic job.
     * The service re-checks ownership, age, status, format and revision.
     */
    public function compress(Request $request, ServiceReport $serviceReport, int $attachment)
    {
        $actor = $this->actor($request, $serviceReport);

        abort_unless($this->creation->role($actor) === 'project_planner', 403);

        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'confirmed' => ['required', 'accepted'],
        ]);

        $result = $this->compression->compress($actor, $serviceReport, $attachment, (int) $data['revision']);

        $reduction = number_format((float) $result['compression_percentage'], 2).'%';
        $message = 'Photo compressed. File size reduced by '.$reduction.'.';

        if (! $result['original_removed']) {
            return redirect()->back()->with('warning', $message.' The original file could not be removed; storage cleanup remains pending.');
        }

        return redirect()->back()->with('success', $message);
    }

    private function actor(Request $request, ServiceReport $report): User
    {
        $actor = $request->user();
        abort_unless($actor instanceof User, 403);

        $this->creation->authorizeView($actor, $report);

        return $actor;
    }

    private function validatedSignature(string $dataUrl, string $role): string
    {
        $prefix = 'data:image/png;base64,';
        if (! str_starts_with($dataUrl, $prefix)) {
            throw ValidationException::withMessages([
                'signatures.'.$role => 'Draw this signature again. Only the built-in signature pad is accepted.',
            ]);
        }

        $encoded = substr($dataUrl, strlen($prefix));
        $binary = base64_decode($encoded, true);
        if ($binary === false || strlen($binary) < 50 || strlen($binary) > 1000000) {
            throw ValidationException::withMessages([
                'signatures.'.$role => 'This signature is invalid or too large. Clear it and sign again.',
            ]);
        }

        $image = @getimagesizefromstring($binary);
        $width = (int) ($image[0] ?? 0);
        $height = (int) ($image[1] ?? 0);
        if (($image['mime'] ?? null) !== 'image/png'
            || $width < 1 || $height < 1
            || $width > 2000 || $height > 800
            || $width * $height > 1600000) {
            throw ValidationException::withMessages([
                'signatures.'.$role => 'This signature image is not valid. Clear it and sign again.',
            ]);
        }

        return $prefix.base64_encode($binary);
    }
}
