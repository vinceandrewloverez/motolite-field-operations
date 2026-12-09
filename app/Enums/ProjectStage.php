<?php

namespace App\Enums;

enum ProjectStage: string
{
    case Registration = 'registration';
    case DesignDocumentation = 'design_documentation';
    case MaterialRequisition = 'material_requisition';
    case DeploymentPreparation = 'deployment_preparation';
    case Deployment = 'deployment';
    case Attendance = 'attendance';
    case ToolboxTalk = 'toolbox_talk';
    case ServiceReport = 'service_report';
    case DailyOperations = 'daily_operations';
    case SiteAcceptance = 'site_acceptance';
    case ProjectCloseout = 'project_closeout';
    case Completed = 'completed';

    public function label(): string
    {
        return match ($this) {
            self::Registration => 'Project Registration',
            self::DesignDocumentation => 'Design Documentation',
            self::MaterialRequisition => 'Material Requisition',
            self::DeploymentPreparation => 'Deployment Preparation',
            self::Deployment => 'Deployment',
            self::Attendance => 'Attendance Verification',
            self::ToolboxTalk => 'Toolbox Talk',
            self::ServiceReport => 'Service Report',
            self::DailyOperations => 'Daily Operations',
            self::SiteAcceptance => 'Site Acceptance',
            self::ProjectCloseout => 'Project Closeout',
            self::Completed => 'Completed',
        };
    }

    public function responsibleRoles(): array
    {
        return match ($this) {
            self::Registration,
            self::DeploymentPreparation,
            self::Deployment,
            self::ProjectCloseout,
            self::Completed => [
                'project_planner',
            ],

            self::DesignDocumentation => [
                'designer',
            ],

            self::MaterialRequisition => [
                'project_planner',
                'warehouseman',
            ],

            self::Attendance,
            self::ToolboxTalk,
            self::ServiceReport,
            self::DailyOperations,
            self::SiteAcceptance => [
                'foreman',
            ],
        };
    }

    public function next(): ?self
    {
        $stages = self::cases();

        $index = array_search($this, $stages, true);

        return $stages[$index + 1] ?? null;
    }
}