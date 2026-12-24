<?php

use Tests\TestDatabase;

require __DIR__.'/../vendor/autoload.php';

if (! is_file(__DIR__.'/../public/build/manifest.json')) {
    fwrite(STDERR, "public/build is missing. The pages are built first, with Node.js: see README.md\n");
    exit(1);
}

// One migrated database for the whole run. Tests in this process connect as superuser and take the rights of the app
// role, see TestCase.
$database = TestDatabase::shared();
$_SERVER['DATABASE_URL_FILE'] = $_ENV['DATABASE_URL_FILE'] = $database->urlFile();
register_shutdown_function($database->drop(...));
