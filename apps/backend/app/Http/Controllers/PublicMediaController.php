<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class PublicMediaController
{
    public function show(string $path): StreamedResponse
    {
        $normalized = trim(str_replace('\\', '/', $path), '/');

        if (
            $normalized === ''
            || str_contains($normalized, '..')
            || str_contains($normalized, "\0")
            || preg_match('#^[a-zA-Z0-9._\-/]+$#', $normalized) !== 1
            || str_starts_with($normalized, 'private/')
            || str_starts_with($normalized, 'borrowing-attachments/')
        ) {
            abort(404);
        }

        $disk = Storage::disk((string) config('museum.public_disk', 'public'));

        try {
            if (! $disk->exists($normalized)) {
                abort(404);
            }

            $mimeType = $disk->mimeType($normalized) ?: 'application/octet-stream';
            $size = $disk->size($normalized);
            $stream = $disk->readStream($normalized);
        } catch (Throwable) {
            abort(404);
        }

        if (! is_resource($stream)) {
            abort(404);
        }

        return response()->stream(static function () use ($stream): void {
            fpassthru($stream);
            fclose($stream);
        }, 200, array_filter([
            'Content-Type' => $mimeType,
            'Content-Length' => $size > 0 ? (string) $size : null,
            'Cache-Control' => 'public, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]));
    }
}
