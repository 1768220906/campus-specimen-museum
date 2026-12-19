<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMNode;

/**
 * Restricted safe HTML whitelist sanitizer (BE-Q10).
 *
 * Strips dangerous tags (script, iframe, object, embed, style, form, svg, etc.),
 * removes all on* event handlers and unsafe protocols (javascript:, data:, vbscript:).
 */
class HtmlSanitizer
{
    /** @var array<string, list<string>> */
    private const ALLOWED_TAGS = [
        'p' => ['class'],
        'br' => [],
        'strong' => [],
        'b' => [],
        'em' => [],
        'i' => [],
        'u' => [],
        's' => [],
        'del' => [],
        'h1' => ['class'],
        'h2' => ['class'],
        'h3' => ['class'],
        'h4' => ['class'],
        'h5' => ['class'],
        'h6' => ['class'],
        'ul' => ['class'],
        'ol' => ['class'],
        'li' => ['class'],
        'blockquote' => ['class'],
        'hr' => [],
        'span' => ['class'],
        'div' => ['class'],
        'a' => ['href', 'title', 'target', 'rel'],
        'img' => ['src', 'alt', 'title', 'width', 'height'],
        'table' => ['class'],
        'thead' => [],
        'tbody' => [],
        'tr' => [],
        'th' => ['colspan', 'rowspan'],
        'td' => ['colspan', 'rowspan'],
    ];

    /** @var list<string> */
    private const DROP_WITH_CONTENT_TAGS = [
        'script',
        'style',
        'iframe',
        'object',
        'embed',
        'applet',
        'form',
        'input',
        'button',
        'textarea',
        'select',
        'svg',
        'math',
        'noscript',
        'template',
    ];

    public static function sanitize(?string $html): string
    {
        if ($html === null || trim($html) === '') {
            return '';
        }

        $dom = new DOMDocument('1.0', 'UTF-8');
        $prevUseErrors = libxml_use_internal_errors(true);

        $wrapped = '<!DOCTYPE html><html><body><div id="__sanitizer_root__">'.$html.'</div></body></html>';
        $dom->loadHTML('<?xml encoding="UTF-8">'.$wrapped, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);

        libxml_clear_errors();
        libxml_use_internal_errors($prevUseErrors);

        $root = $dom->getElementById('__sanitizer_root__');
        if (! $root instanceof DOMElement) {
            return '';
        }

        self::sanitizeChildren($root);

        $output = '';
        foreach ($root->childNodes as $child) {
            $output .= $dom->saveHTML($child);
        }

        return trim($output);
    }

    private static function sanitizeChildren(DOMNode $parent): void
    {
        $children = [];
        foreach ($parent->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child->nodeType === XML_COMMENT_NODE) {
                $parent->removeChild($child);
                continue;
            }

            if ($child->nodeType !== XML_ELEMENT_NODE || ! $child instanceof DOMElement) {
                continue;
            }

            $tag = strtolower($child->tagName);

            if (in_array($tag, self::DROP_WITH_CONTENT_TAGS, true)) {
                $parent->removeChild($child);
                continue;
            }

            if (! array_key_exists($tag, self::ALLOWED_TAGS)) {
                self::sanitizeChildren($child);
                while ($child->firstChild !== null) {
                    $parent->insertBefore($child->firstChild, $child);
                }
                $parent->removeChild($child);
                continue;
            }

            self::sanitizeAttributes($child, self::ALLOWED_TAGS[$tag]);
            self::sanitizeChildren($child);
        }
    }

    /**
     * @param  list<string>  $allowedAttributes
     */
    private static function sanitizeAttributes(DOMElement $element, array $allowedAttributes): void
    {
        $toRemove = [];

        if ($element->hasAttributes()) {
            foreach ($element->attributes as $attr) {
                $name = strtolower($attr->name);
                $value = trim($attr->value);

                if (str_starts_with($name, 'on') || ! in_array($name, $allowedAttributes, true)) {
                    $toRemove[] = $attr->name;
                    continue;
                }

                if ($name === 'href' && ! self::isSafeUrl($value, allowRelative: true)) {
                    $toRemove[] = $attr->name;
                    continue;
                }

                if ($name === 'src' && ! self::isSafeUrl($value, allowRelative: true)) {
                    $toRemove[] = $attr->name;
                    continue;
                }
            }
        }

        foreach ($toRemove as $attrName) {
            $element->removeAttribute($attrName);
        }

        if (strtolower($element->tagName) === 'a' && $element->getAttribute('target') === '_blank') {
            $element->setAttribute('rel', 'noopener noreferrer');
        }
    }

    private static function isSafeUrl(string $url, bool $allowRelative): bool
    {
        if ($url === '') {
            return false;
        }

        $normalized = preg_replace('/[\x00-\x20]+/', '', $url) ?? '';
        $lower = strtolower($normalized);

        if (str_starts_with($lower, 'https://') || str_starts_with($lower, 'http://')) {
            return true;
        }

        if ($allowRelative && str_starts_with($normalized, '/') && ! str_starts_with($normalized, '//')) {
            return true;
        }

        return false;
    }
}
