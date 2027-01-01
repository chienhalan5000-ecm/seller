<?php

namespace App;

use Ecm\Inbox\Event;
use Ecm\Outbox\Outbox;
use Illuminate\Support\Facades\DB;

/** Mounted into the image by run.sh: a handler that stores a row and sends an event, like those of ECM-7. */
class StoreAPing
{
    public function __invoke(Event $event): bool
    {
        DB::table('dev_ping')->insert(['id' => $event->payload['id'], 'version' => 1]);
        Outbox::add('seller.bench.stored', $event->payload['id'], 1, []);

        return true;
    }
}
