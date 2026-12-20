<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class MediaStorageService
{
    private const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

    /** @var list<string> */
    private const PUBLIC_IMAGE_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
    ];

    /** @var list<string> */
    private const PRIVATE_ATTACHMENT_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
    ];

    /** @var array<string, string> */
    private const MIME_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'application/pdf' => 'pdf',
    ];

    /**
     * @param  list<string>|null  $allowedMimeTypes
     * @return array{path: string, url: string, mime_type: string, size: int}
     */
    public function uploadPublicImage(
        UploadedFile $file,
        string $directory = 'uploads/images',
        ?array $allowedMimeTypes = null,
    ): array {
        $mimeType = $this->assertValidFile(
            $file,
            $allowedMimeTypes ?? self::PUBLIC_IMAGE_MIMES,
            '图片格式或大小不符合要求',
        );

        $directory = $this->normalizeDirectory($directory, 'uploads/images');
        $filename = Str::uuid()->toString().'.'.$this->extensionForMime($mimeType);
        $publicDisk = (string) config('museum.public_disk', 'public');
        $storedPath = Storage::disk($publicDisk)->putFileAs($directory, $file, $filename);

        if (! is_string($storedPath) || $storedPath === '') {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, '图片上传失败');
        }

        return [
            'path' => $storedPath,
            'url' => Storage::disk($publicDisk)->url($storedPath),
            'mime_type' => $mimeType,
            'size' => (int) $file->getSize(),
        ];
    }

    /**
     * @param  list<string>|null  $allowedMimeTypes
     * @return array{disk: string, path: string, mime_type: string, size: int}
     */
    public function uploadPrivateAttachment(
        UploadedFile $file,
        string $directory = 'borrowing-attachments',
        ?array $allowedMimeTypes = null,
    ): array {
        $mimeType = $this->assertValidFile(
            $file,
            $allowedMimeTypes ?? self::PRIVATE_ATTACHMENT_MIMES,
            '附件格式或大小不符合要求',
        );

        $directory = $this->normalizeDirectory($directory, 'borrowing-attachments');
        $filename = Str::uuid()->toString().'.'.$this->extensionForMime($mimeType);
        $privateDisk = (string) config('museum.private_disk', 'local');
        $storedPath = Storage::disk($privateDisk)->putFileAs($directory, $file, $filename);

        if (! is_string($storedPath) || $storedPath === '') {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, '附件上传失败');
        }

        return [
            'disk' => $privateDisk,
            'path' => $storedPath,
            'mime_type' => $mimeType,
            'size' => (int) $file->getSize(),
        ];
    }

    public function deleteQuietly(string $disk, ?string $path): void
    {
        if ($path === null || trim($path) === '') {
            return;
        }

        try {
            Storage::disk($disk)->delete($path);
        } catch (Throwable) {
            // Cleanup failures are intentionally ignored.
        }
    }

    /**
     * @param  list<string>  $allowedMimeTypes
     */
    private function assertValidFile(UploadedFile $file, array $allowedMimeTypes, string $message): string
    {
        if (! $file->isValid()) {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, $message);
        }

        $size = $file->getSize();
        if ($size === false || $size <= 0 || $size > self::MAX_FILE_SIZE_BYTES) {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, $message);
        }

        $mimeType = $file->getMimeType();
        if (! is_string($mimeType) || ! in_array($mimeType, $allowedMimeTypes, true)) {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, $message);
        }

        return $mimeType;
    }

    private function extensionForMime(string $mimeType): string
    {
        return self::MIME_EXTENSIONS[$mimeType] ?? 'bin';
    }

    private function normalizeDirectory(string $directory, string $fallback): string
    {
        $normalized = trim(str_replace('\\', '/', $directory), '/');
        if ($normalized === '') {
            return $fallback;
        }

        $segments = array_values(array_filter(
            explode('/', $normalized),
            static fn (string $segment): bool => $segment !== '' && $segment !== '.' && $segment !== '..',
        ));

        return $segments !== [] ? implode('/', $segments) : $fallback;
    }
}
