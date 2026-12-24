<?php

return [

    'default' => 'pgsql',

    'connections' => [

        'pgsql' => [
            'driver' => 'pgsql',
            // The path of the file with the postgres:// URL. AppServiceProvider reads it for each connection.
            'url_file' => env('DATABASE_URL_FILE'),
            'charset' => 'utf8',
            'prefix' => '',
            'search_path' => 'public',
            'mask_bindings_in_exception_messages' => true,
            // PostgreSQL stops a statement of the app role after 5 seconds. These cover a server that does not answer:
            // connecting takes at most 2 seconds, and a connection to a host that is gone fails after about 11.
            'options' => [PDO::ATTR_TIMEOUT => 2],
            'keepalives_idle' => 5,
            'keepalives_interval' => 2,
            'keepalives_count' => 3,
        ],

    ],

];
