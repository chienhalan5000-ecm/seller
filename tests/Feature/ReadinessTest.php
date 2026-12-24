<?php

namespace Tests\Feature;

use Tests\TestCase;

class ReadinessTest extends TestCase
{
    public function test_it_is_ready_with_its_database(): void
    {
        $this->get('/readyz')->assertOk()->assertExactJson(['status' => 'ok']);
    }
}
