<?php

namespace App\Http\Controllers;

use App\Http\Requests\DevPingRequest;
use App\Models\DevPing;
use Ecm\Outbox\Outbox;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DevPingController
{
    public function __invoke(DevPingRequest $request): JsonResponse
    {
        $id = $request->string('id')->value();

        $ping = DB::transaction(function () use ($id): DevPing {
            DevPing::query()->insertOrIgnore(['id' => $id, 'version' => 0]);

            $ping = DevPing::query()->lockForUpdate()->findOrFail($id);
            $ping->version++;
            $ping->save();

            Outbox::add('seller.dev.pinged', $ping->id, $ping->version, $ping->only('id', 'version'));

            return $ping;
        });

        return response()->json($ping->only('id', 'version'), 202);
    }
}
