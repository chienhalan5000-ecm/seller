<?php

// The side of run.sh that talks to the test Kafka and PostgreSQL.

use Ramsey\Uuid\Uuid;
use RdKafka\Conf;
use RdKafka\Producer;
use Tests\Kafka;
use Tests\TestDatabase;

require __DIR__.'/../vendor/autoload.php';

switch ($argv[1]) {
    case 'database':
        echo (new TestDatabase)->url('app');
        break;
    case 'send':
        $conf = new Conf;
        $conf->set('bootstrap.servers', 'seller-test-kafka:9091');
        $producer = new Producer($conf);
        $topic = $producer->newTopic('catalog.events');
        for ($i = 0; $i < (int) $argv[2]; $i++) {
            $topic->producev(0, 0, (string) json_encode(['id' => (string) Uuid::uuid4(), 'filler' => str_repeat('x', 500)]), 'key',
                ['event_id' => (string) Uuid::uuid7(), 'type' => 'catalog.bench.made', 'version' => '1']);
            $producer->poll(0);
        }
        exit($producer->flush(30_000));
    case 'unfinished':
        echo Kafka::unfinished();
}
