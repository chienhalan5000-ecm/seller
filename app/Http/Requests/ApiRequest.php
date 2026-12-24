<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Base of every form request. Laravel mixes the query string into the body and looks for unknown fields in the body
 * only. Here a request that has a body takes no query parameters, and any other request checks its query parameters.
 */
abstract class ApiRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function validationData(): array
    {
        return $this->isReading() ? $this->query->all() : $this->json()->all();
    }

    protected function validateNoUnknownFields(Validator $validator): void
    {
        parent::validateNoUnknownFields($validator);

        $known = $this->isReading() ? array_keys($this->validationRules()) : [];

        foreach (array_diff(array_keys($this->query->all()), $known) as $name) {
            $validator->errors()->add($name, "The query parameter {$name} is not known.");
        }
    }

    private function isReading(): bool
    {
        return $this->isMethodSafe();
    }
}
