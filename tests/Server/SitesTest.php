<?php

namespace Tests\Server;

use PHPUnit\Framework\TestCase;
use Tests\Server;
use Tests\TestDatabase;

/** What a browser gets from the real web server: headers, files and pages. */
class SitesTest extends TestCase
{
    private const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; "
        ."object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    public function test_every_html_answer_has_the_policy_and_no_inline_code(): void
    {
        // The pages of today need no database, and this also shows that they have no session in it.
        $server = new Server(['DATABASE_URL_FILE' => TestDatabase::secretFile('postgres://nobody@127.0.0.1:9/none')]);

        foreach ([
            [200, 'seller.ecm.test', '/'],
            [200, 'seller.ecm.test', '/san-pham/1'],
            [404, 'seller.ecm.test', '/nothing'],
            [503, 'seller.ecm.test', '/readyz'],
            [200, 'admin.ecm.test', '/'],
        ] as [$status, $host, $path]) {
            $answer = $server->open($path, ["Host: {$host}", 'Accept: text/html', 'Accept-Encoding: gzip, zstd']);

            $this->assertSame([$status, 'text/html; charset=utf-8'], [$answer['status'], $answer['headers']['content-type']]);
            $this->assertSame(self::POLICY, $answer['headers']['content-security-policy']);
            $this->assertSame('nosniff', $answer['headers']['x-content-type-options']);
            $this->assertSame('same-origin', $answer['headers']['referrer-policy']);
            $this->assertArrayNotHasKey('server', $answer['headers']);
            // Compressing a secret together with input of a client can show the secret (BREACH), see README.md.
            $this->assertArrayNotHasKey('content-encoding', $answer['headers']);
            $this->assertStringContainsString('<html lang="vi">', $answer['body']);

            preg_match_all('/<script(?![^>]* src=)[^>]*>/', $answer['body'], $inline);
            $this->assertSame($status === 200 ? ['<script data-page="app" type="application/json">'] : [], $inline[0]);
            $this->assertDoesNotMatchRegularExpression('/<style|\sstyle=|\son\w+=/i', $answer['body']);
        }
        $server->stop();
    }

    public function test_answers_that_are_not_pages_have_the_headers_too(): void
    {
        $server = new Server;

        foreach (['/healthz', '/readyz', '/nothing', '/build/assets/nothing.js', '/..%2f..%2fetc/passwd'] as $path) {
            $headers = $server->open($path)['headers'];
            $this->assertSame([self::POLICY, 'nosniff'], [$headers['content-security-policy'], $headers['x-content-type-options']], $path);
        }
        $server->stop();
    }

    public function test_the_service_answers_by_any_name_but_has_pages_only_on_its_two_sites(): void
    {
        $server = new Server;

        foreach (['seller.ecm.test' => 200, 'admin.ecm.test' => 200, 'seller:8080' => 404, 'example.com' => 404] as $host => $page) {
            $this->assertSame(200, $server->open('/healthz', ["Host: {$host}"])['status']);
            $this->assertSame(200, $server->open('/readyz', ["Host: {$host}"])['status']);
            $this->assertSame($page, $server->open('/', ["Host: {$host}", 'Accept: text/html'])['status']);
        }
        $server->stop();
    }

    public function test_built_files_are_compressed_and_kept_for_a_year(): void
    {
        $server = new Server;
        $path = $this->builtFile('resources/js/seller.tsx');

        foreach (['gzip', 'zstd'] as $encoding) {
            $file = $server->open($path, ["Accept-Encoding: {$encoding}"]);
            $this->assertSame(200, $file['status']);
            $this->assertSame($encoding, $file['headers']['content-encoding']);
            $this->assertSame('public, max-age=31536000, immutable', $file['headers']['cache-control']);
            $this->assertStringStartsWith('text/javascript', $file['headers']['content-type']);
        }

        $missing = $server->open('/build/assets/nothing-12345678.js');
        $this->assertSame([404, 'application/problem+json'], [$missing['status'], $missing['headers']['content-type']]);
        $this->assertStringNotContainsString('max-age', $missing['headers']['cache-control'] ?? '');

        // It names the files of both sites.
        $this->assertSame(404, $server->open('/build/manifest.json')['status']);
        $this->assertSame(404, $server->open('/index.php/../build/manifest.json')['status']);
        $server->stop();
    }

    public function test_slow_bodies_sent_to_a_file_or_a_page_keep_nobody_waiting(): void
    {
        $server = new Server;
        $file = $this->builtFile('resources/js/seller.tsx');
        $slow = [];
        for ($i = 0; $i < 20; $i++) {
            $slow[] = $server->openPost($i % 2 ? $file : '/', 1_000);
            fwrite($slow[$i], '{');
        }
        usleep(200_000);

        $seconds = [];
        foreach (['/', $file, '/readyz'] as $path) {
            $start = microtime(true);
            $this->assertSame(200, $server->open($path, ['Host: seller.ecm.test'])['status']);
            $seconds[] = microtime(true) - $start;
        }

        $this->assertLessThan(0.5, max($seconds));
        array_map(fclose(...), $slow);
        $server->stop();
    }

    private function builtFile(string $source): string
    {
        $manifest = json_decode((string) file_get_contents(dirname(__DIR__, 2).'/public/build/manifest.json'), true);

        return '/build/'.$manifest[$source]['file'];
    }
}
