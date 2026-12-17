<?php

namespace App\Enums;

enum ProjectStatus: string
{
    case Planned = 'planned';
    case Mobilizing = 'mobilizing';
    case Ongoing = 'ongoing';
    case OnHold = 'on_hold';
    case Delayed = 'delayed';
    case Completed = 'completed';

    public function label(): string
    {
        return match ($this) {
            self::Planned => 'Planned',
            self::Mobilizing => 'Mobilizing',
            self::Ongoing => 'Ongoing',
            self::OnHold => 'On Hold',
            self::Delayed => 'Delayed',
            self::Completed => 'Completed',
        };
    }
}
