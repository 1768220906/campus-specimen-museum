<?php

namespace Tests\Unit\Support;

use App\Support\HtmlSanitizer;
use App\Support\ReminderConfigValidator;
use RuntimeException;
use Tests\TestCase;

class FoundationTest extends TestCase
{
    public function test_html_sanitizer_strips_xss_and_keeps_safe_markup(): void
    {
        $dirty = '<p onclick="alert(1)">安全正文</p><script>alert(2)</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(3)">坏链</a><a href="https://example.com" target="_blank">好链</a><img src="/storage/a.jpg" onerror="alert(4)" alt="标本">';
        $clean = HtmlSanitizer::sanitize($dirty);

        $this->assertStringContainsString('<p>安全正文</p>', $clean);
        $this->assertStringNotContainsString('<script', $clean);
        $this->assertStringNotContainsString('<iframe', $clean);
        $this->assertStringNotContainsString('onclick', $clean);
        $this->assertStringNotContainsString('onerror', $clean);
        $this->assertStringNotContainsString('javascript:', $clean);
        $this->assertStringContainsString('href="https://example.com"', $clean);
        $this->assertStringContainsString('rel="noopener noreferrer"', $clean);
        $this->assertStringContainsString('src="/storage/a.jpg"', $clean);
    }

    public function test_reminder_config_validator_rejects_invalid_values(): void
    {
        config(['reminder.advance_hours' => '24']);
        $this->assertSame(24, ReminderConfigValidator::validate());

        foreach ([null, '', '0', '-5', 'abc', '24.5'] as $invalid) {
            config(['reminder.advance_hours' => $invalid]);
            try {
                ReminderConfigValidator::validate();
                $this->fail('Expected RuntimeException for invalid REMINDER_ADVANCE_HOURS');
            } catch (RuntimeException) {
                $this->assertTrue(true);
            }
        }
    }
}
