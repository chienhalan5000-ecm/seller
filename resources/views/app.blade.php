@php($site = App\Http\Site::of(request()))
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>{{ $site->title() }}</title>
    <link rel="icon" href="{{ Vite::asset('resources/icon.svg') }}">
    {{-- The file of the page too, so that the browser does not find out about it only after the entry has run. --}}
    @vite(['resources/css/app.css', "resources/js/{$site->value}.tsx", "resources/js/{$site->value}/pages/{$page['component']}.tsx"])
</head>
<body>
    @inertia
</body>
</html>
