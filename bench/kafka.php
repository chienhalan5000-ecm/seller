<?php

use App\StoreAPing;

// config/kafka.php with the handler of the measurement.
return ['topics' => ['catalog.events'], 'handlers' => ['catalog.bench.made' => StoreAPing::class]] + [
    'brokers' => env('KAFKA_BROKERS'),
    'username' => env('KAFKA_USERNAME'),
    'password_file' => env('KAFKA_PASSWORD_FILE'),
];
