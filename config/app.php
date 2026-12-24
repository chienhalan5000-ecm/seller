<?php

// Only what differs from the defaults of the framework, which Laravel merges in: vendor/laravel/framework/config.
return [

    'name' => 'seller',

    // `dev` or `production`. Laravel gives no meaning to `dev`: it is neither local nor production.
    'env' => env('APP_ENV', ''), // empty is refused by app:start; null would also break the log

    // Always off: the debug page shows SQL, settings and source code.
    'debug' => false,

];
