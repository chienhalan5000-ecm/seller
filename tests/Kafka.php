<?php

namespace Tests;

use PHPUnit\Framework\Assert;
use RdKafka\Conf;
use RdKafka\KafkaConsumer;
use RdKafka\Producer;
use RdKafka\TopicPartition;

/** The throwaway Kafka of tests/compose.yaml, with the user and the rights of the platform. Each topic has one partition. */
final class Kafka
{
    public const PASSWORD = 'not-a-secret-only-for-tests';

    public const TOPICS = ['catalog.events', 'pricing.events'];

    /** @return array<string, string> the environment of the worker */
    public static function settings(): array
    {
        return [
            'KAFKA_BROKERS' => 'seller-test-kafka:9092',
            'KAFKA_USERNAME' => 'seller',
            'KAFKA_PASSWORD_FILE' => TestDatabase::secretFile(self::PASSWORD),
        ];
    }

    /** @param  array<string, mixed>  $payload */
    public static function send(string $topic, string $type, string $eventId, array $payload, string $traceparent = ''): void
    {
        $producer = new Producer(self::admin());
        $producer->newTopic($topic)->producev(0, 0, (string) json_encode($payload), 'key',
            ['event_id' => $eventId, 'type' => $type, 'version' => '1', 'traceparent' => $traceparent]);
        Assert::assertSame(RD_KAFKA_RESP_ERR_NO_ERROR, $producer->flush(10_000));
    }

    /** How many events the worker has not committed yet. */
    public static function unfinished(): int
    {
        $client = new KafkaConsumer(self::admin(['group.id' => 'seller.worker']));
        $partitions = array_map(fn (string $topic) => new TopicPartition($topic, 0), self::TOPICS);
        $unfinished = 0;
        foreach ($client->getCommittedOffsets($partitions, 10_000) as $committed) {
            $low = $high = 0;
            $client->queryWatermarkOffsets($committed->getTopic(), 0, $low, $high, 10_000);
            $unfinished += $high - max(0, $committed->getOffset());
        }

        return $unfinished;
    }

    /** @param  array<string, string>  $settings */
    private static function admin(array $settings = []): Conf
    {
        $conf = new Conf;
        foreach ($settings + ['bootstrap.servers' => 'seller-test-kafka:9091'] as $name => $value) {
            $conf->set($name, $value);
        }

        return $conf;
    }
}
