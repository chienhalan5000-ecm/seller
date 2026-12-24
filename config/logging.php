<?php

use App\Logging\JsonFormatter;
use Monolog\Handler\StreamHandler;

return [

    'default' => 'stdout',

    'deprecations' => ['channel' => 'stdout', 'trace' => false],

    'channels' => [

        'stdout' => [
            'driver' => 'monolog',
            'handler' => StreamHandler::class,
            'handler_with' => ['stream' => 'php://stdout'],
            'formatter' => JsonFormatter::class,
        ],

    ],

];
