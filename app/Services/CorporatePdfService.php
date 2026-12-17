<?php

namespace App\Services;

use Barryvdh\DomPDF\Facade\Pdf as PdfFacade;
use Barryvdh\DomPDF\PDF;
use Dompdf\Canvas;
use Dompdf\FontMetrics;

class CorporatePdfService
{
    /**
     * Render a prepared, authorized report view.
     *
     * Controllers must enforce RBAC before invoking this service.
     * View data must be constructed on the server from the report's
     * actual records, not from arbitrary request-supplied HTML.
     */
    public function render(string $view, array $data = []): PDF
    {
        $pdf = PdfFacade::loadView($view, $data)
            ->setPaper('a4', 'portrait');

        // Do not allow the renderer to fetch remote resources or run
        // embedded scripts. Logos and authorized evidence are embedded
        // using locally generated data URIs.
        $options = $pdf->getDomPDF()->getOptions();
        $options->setIsRemoteEnabled(false);
        $options->setIsPhpEnabled(false);
        $options->setIsJavascriptEnabled(false);
        $options->setDefaultFont('DejaVu Sans');

        $pdf->render();

        // Match the shared Blade layout's A4 margins and fixed footer.
        // Use the final rendered page count, not a hard-coded total.
        $pdf->getDomPDF()->getCanvas()->page_script(
            static function (
                int $pageNumber,
                int $pageCount,
                Canvas $canvas,
                FontMetrics $fontMetrics
            ): void {
                $label = sprintf('Page %d of %d', $pageNumber, $pageCount);
                $font = $fontMetrics->getFont('DejaVu Sans', 'normal')
                    ?? $fontMetrics->getFont('Helvetica', 'normal');

                $fontSize = 7.1;
                $rightMargin = 15 * 72 / 25.4;
                $textWidth = $fontMetrics->getTextWidth($label, $font, $fontSize);

                $canvas->text(
                    $canvas->get_width() - $rightMargin - $textWidth,
                    $canvas->get_height() - 34.5,
                    $label,
                    $font,
                    $fontSize,
                    [0.337, 0.392, 0.455]
                );
            }
        );

        return $pdf;
    }
}
