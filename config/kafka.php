<?php

return [

    'brokers' => env('KAFKA_BROKERS'),

    'username' => env('KAFKA_USERNAME'),

    // The path of the file with the password. The worker reads it when it starts.
    'password_file' => env('KAFKA_PASSWORD_FILE'),

    'topics' => ['catalog.events', 'pricing.events'],

    // Event type => class whose __invoke(Event $event) stores the result, see README.md. Other types are skipped.
    'handlers' => [],

];
