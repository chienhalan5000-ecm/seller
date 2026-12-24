<?php

return [

    // Always off, whatever INERTIA_SSR_ENABLED says; the package has it on. There is no Node.js in the image, and pages
    // behind a login need no search engine.
    'ssr' => ['enabled' => false],

    // Always off: it writes every request to disk and shows it at /_inertia/devtools.
    'devtools' => ['enabled' => false],

    // Where the tests look for the page that a controller names.
    'pages' => [
        'ensure_pages_exist' => false,
        'paths' => [resource_path('js/seller/pages'), resource_path('js/admin/pages')],
        'extensions' => ['tsx'],
    ],

];
