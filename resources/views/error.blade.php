{{-- What a browser sees when a request fails. It needs no JavaScript. $problem is App\Http\Problem. --}}
@php($text = match ($problem['status']) {
    403 => 'Bạn không có quyền xem trang này',
    404 => 'Không tìm thấy trang',
    503 => 'Trang tạm thời chưa sẵn sàng, hãy thử lại sau ít phút',
    default => 'Có lỗi xảy ra',
})
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $text }} - {{ $site->title() }}</title>
    <link rel="icon" href="{{ Vite::asset('resources/icon.svg') }}">
    @vite('resources/css/app.css')
</head>
<body>
    <main class="page-width py-10">
        <h1 class="text-title font-semibold">{{ $text }}</h1>
        <p class="mt-4"><a class="link" href="/">Về trang đầu</a></p>
        @isset($problem['trace_id'])
            <p class="mt-4 text-small text-muted">Mã lỗi để báo cho bộ phận hỗ trợ: {{ $problem['trace_id'] }}</p>
        @endisset
    </main>
</body>
</html>
