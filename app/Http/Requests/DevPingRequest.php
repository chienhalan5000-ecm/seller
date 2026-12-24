<?php

namespace App\Http\Requests;

class DevPingRequest extends ApiRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['id' => ['required', 'string', 'uuid']];
    }
}
