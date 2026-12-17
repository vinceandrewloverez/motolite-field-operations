<?php

namespace App\Enums;

enum UserRole: string
{
    case SystemAdmin = 'system_admin';
    case Designer = 'designer';
    case ProjectPlanner = 'project_planner';
    case Foreman = 'foreman';
    case Worker = 'worker';
    case Warehouseman = 'warehouseman';

    public function label(): string
    {
        return match ($this) {
            self::SystemAdmin => 'System Admin',
            self::Designer => 'Designer',
            self::ProjectPlanner => 'Planner / Manager',
            self::Foreman => 'Foreman / Leadman',
            self::Worker => 'Worker',
            self::Warehouseman => 'Warehouseman',
        };
    }

    public function modules(): array
    {
        return match ($this) {
            self::SystemAdmin,
            self::Designer,
            self::ProjectPlanner => [
                'field_operations',
                'warehouse_inventory',
            ],

            self::Foreman,
            self::Worker => [
                'field_operations',
            ],

            self::Warehouseman => [
                'warehouse_inventory',
            ],
        };
    }
}
