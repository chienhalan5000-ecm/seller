<?php

namespace Tests\Feature;

use App\Models\DevPing;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;
use Tests\TestCase;

class DevPingTest extends TestCase
{
    public function test_it_stores_the_row_and_its_event(): void
    {
        $id = (string) Str::uuid();
        $trace = '4bf92f3577b34da6a3ce929d0e0e4736';

        foreach ([1, 2] as $version) {
            $this->postJson('/dev/ping', ['id' => $id], ['traceparent' => "00-{$trace}-00f067aa0ba902b7-01"])
                ->assertStatus(202)
                ->assertExactJson(['id' => $id, 'version' => $version]);
        }

        $this->assertSame(2, DevPing::query()->findOrFail($id)->version);
        $events = $this->outbox($id);
        $this->assertSame(['seller.dev.pinged', 'seller.dev.pinged'], $events->pluck('type')->all());
        $this->assertSame([1, 2], $events->pluck('version')->all());
        $this->assertSame(
            [['id' => $id, 'version' => 1], ['id' => $id, 'version' => 2]],
            $events->map(fn ($event) => json_decode($event->payload, true))->all(),
        );
        $this->assertCount(2, $events->pluck('event_id')->unique());
        foreach ($events as $event) {
            $this->assertMatchesRegularExpression("/^00-{$trace}-[0-9a-f]{16}-01$/", $event->traceparent);
        }
    }

    public function test_it_sends_the_payload_of_the_contract_and_nothing_that_is_not_in_it(): void
    {
        $id = (string) Str::uuid();
        $this->postJson('/dev/ping', ['id' => $id])->assertStatus(202);

        $event = $this->outbox($id)->sole();
        $schema = json_decode((string) file_get_contents(
            base_path("vendor/chienhalan5000-ecm/contracts/events/seller/{$event->type}.schema.json"),
        ));
        // Consumers accept unknown fields. The publisher must not have any: it is a typo or data that nobody approved.
        $schema->additionalProperties = false;
        $error = (new Validator)->validate(json_decode($event->payload), $schema)->error();

        $this->assertNull($error, $error ? (string) json_encode((new ErrorFormatter)->format($error)) : '');
    }

    public function test_it_uses_one_aggregate_id_however_the_client_writes_the_uuid(): void
    {
        $id = (string) Str::uuid();

        $this->postJson('/dev/ping', ['id' => Str::upper($id)])->assertStatus(202)->assertJsonPath('id', $id);
        $this->postJson('/dev/ping', ['id' => $id])->assertStatus(202);

        $this->assertSame([1, 2], $this->outbox($id)->pluck('version')->all());
    }

    public function test_it_stores_nothing_when_the_event_cannot_be_stored(): void
    {
        $id = (string) Str::uuid();
        $this->postJson('/dev/ping', ['id' => $id])->assertStatus(202);

        DB::statement('RESET SESSION AUTHORIZATION');
        DB::statement('REVOKE INSERT ON outbox FROM seller_app');
        DB::statement('SET SESSION AUTHORIZATION seller_app');

        $this->postJson('/dev/ping', ['id' => $id])->assertStatus(500);
        $this->assertSame(1, DevPing::query()->findOrFail($id)->version);
    }
}
