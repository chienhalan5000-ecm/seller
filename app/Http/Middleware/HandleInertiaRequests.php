<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;
use Inertia\Support\Header;
use Symfony\Component\HttpFoundation\Response;

/**
 * For the routes of both sites. It shares one prop with every page, `errors` of the package. A new one goes into a
 * method `share` here and into PagesTest: it is sent to every page, and everybody can read it in the browser.
 */
class HandleInertiaRequests extends Middleware
{
    /** The page is older than the built files, so the browser loads it again. */
    public function onVersionChange(Request $request, Response $response): Response
    {
        $response = parent::onVersionChange($request, $response);
        // The package sends the full address, which starts with http when TLS ends in front of this service.
        $response->headers->set(Header::LOCATION, $request->getRequestUri());

        return $response;
    }
}
