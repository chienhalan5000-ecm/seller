<?php

namespace Tests\Feature;

use App\ExampleProducts;
use Illuminate\Routing\Route as Page;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

class PagesTest extends TestCase
{
    private const SELLER = 'http://seller.ecm.test';

    private const ADMIN = 'http://admin.ecm.test';

    /**
     * Every page, with every field it may send to the browser. `*` stands for each item of a list.
     *
     * @return array<string, array{string, string, list<string>}> address, component, fields
     */
    public static function pages(): array
    {
        return [
            'seller.ecm.test/' => [self::SELLER.'/', 'Products', [
                'products.*.id', 'products.*.name', 'products.*.price', 'products.*.currency', 'products.*.stock', 'products.*.status',
            ]],
            'seller.ecm.test/san-pham/{id}' => [self::SELLER.'/san-pham/1', 'ProductDetail', [
                'product.id', 'product.name', 'product.price', 'product.currency', 'product.stock', 'product.status', 'product.description',
            ]],
            // The design of ECM-36, only with APP_ENV=dev. With `?id=` the form also gets a product: DesignProductsTest.
            'seller.ecm.test/thiet-ke/san-pham' => [self::SELLER.'/thiet-ke/san-pham', 'ProductList', [
                'products.*.id', 'products.*.name', 'products.*.picture', 'products.*.price_from', 'products.*.price_to',
                'products.*.currency', 'products.*.variants', 'products.*.status', 'products.*.reason', 'products.*.complete',
                'products.*.changed_at',
                'shop.name', 'shop.waiting',
            ]],
            'seller.ecm.test/thiet-ke/san-pham/them' => [self::SELLER.'/thiet-ke/san-pham/them', 'ProductForm', [
                'categories.*.id', 'categories.*.name',
                'categories.*.attributes.*.id', 'categories.*.attributes.*.name', 'categories.*.attributes.*.required',
                'categories.*.attributes.*.options.*.name',
                'categories.*.children.*.id', 'categories.*.children.*.name', 'categories.*.children.*.picture',
                'product',
                'shop.name', 'shop.waiting',
            ]],
            // The design of ECM-44, only with APP_ENV=dev.
            'seller.ecm.test/thiet-ke/don-hang' => [self::SELLER.'/thiet-ke/don-hang', 'OrderList', [
                'orders.*.id', 'orders.*.status', 'orders.*.urgency', 'orders.*.deadline', 'orders.*.cancelled_after',
                'orders.*.note', 'orders.*.changed_at', 'orders.*.receiver', 'orders.*.phone',
                'orders.*.item.name', 'orders.*.item.variant', 'orders.*.item.quantity', 'orders.*.item.picture',
                'orders.*.more', 'orders.*.pieces', 'orders.*.to_collect', 'orders.*.currency',
                'now',
                'shop.name', 'shop.waiting',
            ]],
            // ECM-45. The only page with the full phone number and the address.
            'seller.ecm.test/thiet-ke/don-hang/{id}' => [self::SELLER.'/thiet-ke/don-hang/ECM2612250001-1', 'OrderDetail', [
                'order.id', 'order.status', 'order.urgency', 'order.deadline', 'order.cancelled_after',
                'order.receiver.name', 'order.receiver.phone', 'order.receiver.address',
                'order.amounts.goods', 'order.amounts.voucher', 'order.amounts.shipping', 'order.amounts.to_collect',
                'order.amounts.commission', 'order.amounts.tax', 'order.amounts.expected',
                'order.freight', 'order.note', 'order.events.*.at', 'order.events.*.text', 'order.changed_at',
                'order.lines.*.name', 'order.lines.*.variant', 'order.lines.*.price', 'order.lines.*.quantity', 'order.lines.*.picture',
                'order.currency',
                'shop.name', 'shop.waiting',
            ]],
            'admin.ecm.test/' => [self::ADMIN.'/', 'ReviewQueue', [
                'products.*.id', 'products.*.name', 'products.*.shop_name', 'products.*.submitted_at',
            ]],
        ];
    }

    /** @param  list<string>  $fields */
    #[DataProvider('pages')]
    public function test_the_browser_gets_exactly_the_listed_fields(string $url, string $component, array $fields): void
    {
        $this->app->instance(ExampleProducts::class, new class extends ExampleProducts
        {
            public function all(): Collection
            {
                return parent::all()->each->forceFill(['shop_phone' => '0912345678', 'internal_cost' => 99_999_001]);
            }
        });

        $document = $this->get($url)->assertOk();
        $page = $document->viewData('page');
        // `errors` is the only shared prop. Inertia adds it, for forms; it stays empty without a session.
        $this->assertSame(['component', 'props', 'url', 'version', 'sharedProps'], array_keys($page));
        $this->assertSame(['errors'], $page['sharedProps']);
        $this->assertSame($component, $page['component']);

        $visit = $this->get($url, ['X-Inertia' => 'true', 'X-Inertia-Version' => $page['version']])->assertOk();
        $props = $visit->json('props');
        $this->assertSame([], Arr::pull($props, 'errors'));
        $sent = array_map(fn (string $path) => preg_replace('/\.\d+\./', '.*.', $path), array_keys(Arr::dot($props)));
        $this->assertSame($fields, array_values(array_unique($sent)));

        foreach ([$document, $visit] as $response) {
            $this->assertStringNotContainsString('0912345678', (string) $response->getContent());
            $this->assertStringNotContainsString('99999001', (string) $response->getContent());
        }
    }

    public function test_the_list_above_has_every_page(): void
    {
        $pages = collect(Route::getRoutes()->getRoutes())
            ->filter(fn (Page $route) => $route->getDomain() !== null)
            ->map(fn (Page $route) => $route->getDomain().'/'.ltrim($route->uri(), '/'));

        $this->assertEqualsCanonicalizing(array_keys(self::pages()), $pages->all());
    }

    public function test_each_site_has_its_own_pages_and_an_unknown_host_has_none(): void
    {
        $this->assertProblem($this->get(self::ADMIN.'/san-pham/1', ['Accept' => '*/*']), 404);

        foreach (['http://seller:8080', 'http://seller.ecm.test.example.com', 'http://localhost'] as $host) {
            foreach (['/', '/san-pham/1'] as $path) {
                $this->assertProblem($this->get($host.$path, ['Accept' => 'text/html']), 404);
            }
        }
        foreach ([self::SELLER, self::ADMIN, 'http://seller:8080'] as $host) {
            $this->get("{$host}/readyz")->assertOk();
            $this->postJson("{$host}/dev/ping", ['id' => '7b0f6a52-9d5e-4a53-8a52-3a0c0f0f6f11'])->assertStatus(202);
        }
    }

    public function test_a_page_needs_no_session_and_no_absolute_address(): void
    {
        $page = $this->get(self::SELLER.'/')->assertOk();

        $this->assertSame([], $page->headers->getCookies());
        // Behind the tunnel PHP sees http, so an absolute address would be blocked on the https page.
        $this->assertStringNotContainsString('http:', (string) $page->getContent());
        $this->assertStringContainsString(' src="/build/assets/', (string) $page->getContent());

        // An open tab after a release: the browser must load the new files.
        $this->get(self::SELLER.'/san-pham/1?a=1', ['X-Inertia' => 'true', 'X-Inertia-Version' => 'old'])
            ->assertStatus(409)
            ->assertHeader('X-Inertia-Location', '/san-pham/1?a=1');
    }

    /** phpunit.xml sets INERTIA_SSR_ENABLED=true, the mistake an operator could make. */
    public function test_no_page_is_sent_to_a_rendering_server(): void
    {
        $this->assertTrue((bool) getenv('INERTIA_SSR_ENABLED'));
        config(['inertia.ssr.ensure_bundle_exists' => false]);
        Http::fake();

        $this->get(self::SELLER.'/')->assertOk();

        Http::assertNothingSent();
    }

    public function test_a_browser_sees_an_error_as_a_page_and_a_program_as_a_problem(): void
    {
        Route::domain('seller.ecm.test')->get('/broken', fn () => throw new RuntimeException('secret'));
        $browser = ['Accept' => 'text/html,application/xhtml+xml,*/*;q=0.8'];

        $this->assertErrorPage($this->get(self::SELLER.'/nothing', $browser), 404, 'Không tìm thấy trang');
        $this->assertErrorPage($this->get(self::SELLER.'/san-pham/999', $browser), 404, 'Không tìm thấy trang');
        $this->assertErrorPage($this->get(self::ADMIN.'/san-pham/1', $browser), 404, 'Không tìm thấy trang');
        $this->assertErrorPage($this->get(self::SELLER.'/broken', $browser), 500, 'Có lỗi xảy ra');
        $this->assertErrorPage($this->get(self::SELLER.'/dev/ping', $browser), 405, 'Có lỗi xảy ra')->assertHeader('Allow', 'POST');

        foreach (['application/json', '*/*'] as $accept) {
            $this->assertProblem($this->get(self::SELLER.'/nothing', ['Accept' => $accept]), 404);
            $this->assertProblem($this->get(self::SELLER.'/broken', ['Accept' => $accept]), 500);
        }
    }

    /**
     * @param  TestResponse<Response>  $response
     * @return TestResponse<Response>
     */
    private function assertErrorPage(TestResponse $response, int $status, string $text): TestResponse
    {
        $this->assertMatchesRegularExpression('/[0-9a-f]{32}/', (string) $response->getContent()); // the trace id
        $this->assertStringNotContainsString('secret', (string) $response->getContent());

        return $response->assertStatus($status)
            ->assertHeader('Content-Type', 'text/html; charset=utf-8')
            ->assertSee($text);
    }
}
