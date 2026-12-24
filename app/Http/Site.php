<?php

namespace App\Http;

use Illuminate\Http\Request;

/** Two sites with their own host name, routes/<site>.php and resources/js/<site>.tsx. */
enum Site: string
{
    case Seller = 'seller';
    case Admin = 'admin';

    public static function of(Request $request): ?self
    {
        return array_find(self::cases(), fn (self $site) => $site->host() === $request->getHost());
    }

    public function host(): string
    {
        return (string) config("sites.{$this->value}");
    }

    /** Also in resources/js/<site>.tsx. This one is for the time before React runs, and for error pages. */
    public function title(): string
    {
        return match ($this) {
            self::Seller => 'Kênh người bán',
            self::Admin => 'Quản trị sàn',
        };
    }
}
