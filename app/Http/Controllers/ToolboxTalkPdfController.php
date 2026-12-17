<?php

namespace App\Http\Controllers;

use App\Models\ToolboxTalk;
use App\Models\User;
use App\Services\ToolboxTalkPdfService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Read-only Toolbox Talk PDF endpoint.
 *
 * This mirrors ToolboxTalkController::ensureTalkAccess exactly:
 * planners may view all talks; a foreman may view only their own
 * general talks or site talks assigned to their deployment.
 */
class ToolboxTalkPdfController extends Controller
{
    public function __construct(
        private ToolboxTalkPdfService $pdfService
    ) {}

    public function __invoke(
        Request $request,
        ToolboxTalk $toolboxTalk
    ): Response {
        $user = $request->user();

        abort_unless($user instanceof User, 403);

        $this->ensureTalkAccess($user, $toolboxTalk);

        $pdf = $this->pdfService->render($toolboxTalk);

        $safeReference = preg_replace(
            '/[^A-Za-z0-9._-]+/',
            '-',
            (string) $toolboxTalk->reference_number
        );

        $reference = trim((string) $safeReference, '.-')
            ?: 'toolbox-talk-'.$toolboxTalk->id;

        $filename = $reference
            .($toolboxTalk->isDraft() ? '-draft' : '')
            .'.pdf';

        $response = $request->boolean('download')
            ? $pdf->download($filename)
            : $pdf->stream($filename);

        // Operational and personnel records must not be publicly cached.
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }

    private function role(User $user): string
    {
        return $user->role instanceof \BackedEnum
            ? (string) $user->role->value
            : (string) $user->role;
    }

    private function ensureTalkAccess(User $user, ToolboxTalk $talk): void
    {
        $role = $this->role($user);

        abort_unless(
            in_array($role, ['project_planner', 'foreman'], true),
            403
        );

        if ($role === 'project_planner') {
            return;
        }

        if ($talk->isGeneralToolbox()) {
            abort_unless(
                (int) $talk->created_by === (int) $user->id,
                403
            );

            return;
        }

        abort_unless(
            $talk->deployment !== null
                && (int) $talk->deployment->foreman_id === (int) $user->id,
            403
        );
    }
}
