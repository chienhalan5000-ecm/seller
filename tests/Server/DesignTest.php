<?php

namespace Tests\Server;

use PHPUnit\Framework\TestCase;
use Tests\Server;

/** The pages below /thiet-ke hold invented data, for the review of the design. */
class DesignTest extends TestCase
{
    public function test_the_design_pages_do_not_exist_in_production(): void
    {
        foreach (['dev' => 200, 'production' => 404] as $environment => $status) {
            $server = new Server(['APP_ENV' => $environment]);

            foreach (['/thiet-ke/san-pham', '/thiet-ke/san-pham/them', '/thiet-ke/san-pham/them?id=1000'] as $path) {
                $this->assertSame($status, $server->open($path, ['Host: seller.ecm.test', 'Accept: text/html'])['status'], $path);
            }
            foreach (['/thiet-ke/don-hang', '/thiet-ke/don-hang/ECM2612250001-1'] as $path) {
                $this->assertSame($status, $server->open($path, ['Host: seller.ecm.test', 'Accept: text/html'])['status'], $path);
            }
            $this->assertSame(404, $server->open('/thiet-ke/san-pham', ['Host: admin.ecm.test', 'Accept: text/html'])['status']);
            $server->stop();
        }
    }
}
