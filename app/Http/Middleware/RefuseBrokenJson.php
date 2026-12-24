<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/** Laravel reads a body that is not JSON as an empty one. The client should learn what is wrong instead. */
class RefuseBrokenJson
{
    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next): Response
    {
        $body = $request->getContent();
        $isBroken = $request->isJson()
            ? $body !== '' && ! json_validate($body)
            // PHP takes a multipart form apart and leaves the body empty.
            : $body !== '' || $request->request->count() + $request->files->count() > 0;

        if ($isBroken) {
            throw new BadRequestHttpException('The body is not JSON');
        }

        return $next($request);
    }
}
