<?php

namespace App\Storage;

use Illuminate\Support\Facades\Http;
use League\Flysystem\Config;
use League\Flysystem\FileAttributes;
use League\Flysystem\FilesystemAdapter;
use League\Flysystem\UnableToCopyFile;
use League\Flysystem\UnableToDeleteDirectory;
use League\Flysystem\UnableToDeleteFile;
use League\Flysystem\UnableToMoveFile;
use League\Flysystem\UnableToReadFile;
use League\Flysystem\UnableToRetrieveMetadata;
use League\Flysystem\UnableToSetVisibility;
use League\Flysystem\UnableToWriteFile;
use League\Flysystem\Visibility;
use Throwable;

/**
 * Flysystem 3 adapter for Tencent CloudBase PG-mode Storage HTTP API (pgstore).
 *
 * Uses a server-side service_role API Key against a single private bucket,
 * isolating public vs. private objects via separate path prefixes.
 */
class CloudBasePgFilesystemAdapter implements FilesystemAdapter
{
    private readonly string $baseUrl;

    private readonly string $bucket;

    private readonly string $apiKey;

    private readonly string $prefix;

    private readonly string $publicUrlBase;

    private readonly int $timeoutSeconds;

    public function __construct(
        string $baseUrl,
        string $bucket,
        string $apiKey,
        string $prefix = '',
        string $publicUrlBase = '',
        int $timeoutSeconds = 30,
    ) {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->bucket = trim($bucket, '/');
        $this->apiKey = trim($apiKey);
        $this->prefix = trim(str_replace('\\', '/', $prefix), '/');
        $this->publicUrlBase = rtrim($publicUrlBase, '/');
        $this->timeoutSeconds = max(5, $timeoutSeconds);
    }

    public function getUrl(string $path): string
    {
        $normalized = ltrim(str_replace('\\', '/', $path), '/');
        if ($this->publicUrlBase === '') {
            return '/api/v1/media/'.$normalized;
        }

        return $this->publicUrlBase.'/'.$this->encodePath($normalized);
    }

    public function fileExists(string $path): bool
    {
        return $this->fetchObjectInfo($path) !== null;
    }

    public function directoryExists(string $path): bool
    {
        return false;
    }

    public function write(string $path, string $contents, Config $config): void
    {
        $objectKey = $this->prefixedKey($path);
        $mimeType = $this->detectMimeType($contents, $config);

        try {
            $response = $this->client()
                ->withHeaders(['x-upsert' => 'true'])
                ->withBody($contents, $mimeType)
                ->post($this->objectUrl($objectKey));
        } catch (Throwable $exception) {
            throw UnableToWriteFile::atLocation($path, $exception->getMessage(), $exception);
        }

        if (! $response->successful()) {
            throw UnableToWriteFile::atLocation(
                $path,
                "CloudBase storage upload failed ({$response->status()}): ".$response->body(),
            );
        }
    }

    public function writeStream(string $path, $contents, Config $config): void
    {
        $data = stream_get_contents($contents);
        if ($data === false) {
            throw UnableToWriteFile::atLocation($path, 'Failed to read upload stream.');
        }

        $this->write($path, $data, $config);
    }

    public function read(string $path): string
    {
        $objectKey = $this->prefixedKey($path);

        try {
            $response = $this->client()->get($this->objectUrl($objectKey));
        } catch (Throwable $exception) {
            throw UnableToReadFile::fromLocation($path, $exception->getMessage(), $exception);
        }

        if (! $response->successful()) {
            throw UnableToReadFile::fromLocation(
                $path,
                "CloudBase storage read failed ({$response->status()}).",
            );
        }

        return $response->body();
    }

    public function readStream(string $path)
    {
        $contents = $this->read($path);
        $stream = fopen('php://temp', 'r+b');
        if ($stream === false) {
            throw UnableToReadFile::fromLocation($path, 'Unable to open temporary stream.');
        }

        fwrite($stream, $contents);
        rewind($stream);

        return $stream;
    }

    public function delete(string $path): void
    {
        $objectKey = $this->prefixedKey($path);

        try {
            $response = $this->client()->delete($this->objectUrl($objectKey));
        } catch (Throwable $exception) {
            throw UnableToDeleteFile::atLocation($path, $exception->getMessage(), $exception);
        }

        if ($response->status() === 404) {
            return;
        }

        if (! $response->successful()) {
            throw UnableToDeleteFile::atLocation(
                $path,
                "CloudBase storage delete failed ({$response->status()}): ".$response->body(),
            );
        }
    }

    public function deleteDirectory(string $path): void
    {
        throw UnableToDeleteDirectory::atLocation($path, 'Directory deletion is not supported by CloudBase PG storage adapter.');
    }

    public function createDirectory(string $path, Config $config): void
    {
        // CloudBase PG storage uses flat object keys; virtual directories require no creation.
    }

    public function setVisibility(string $path, string $visibility): void
    {
        throw UnableToSetVisibility::atLocation($path, 'Per-object visibility is governed by bucket RLS policies.');
    }

    public function visibility(string $path): FileAttributes
    {
        return new FileAttributes(
            $path,
            null,
            $this->prefix === 'public' ? Visibility::PUBLIC : Visibility::PRIVATE,
        );
    }

    public function mimeType(string $path): FileAttributes
    {
        $info = $this->requireObjectInfo($path, 'mime_type');
        $mimeType = is_string($info['content_type'] ?? null) ? $info['content_type'] : null;
        if ($mimeType === null || $mimeType === '') {
            throw UnableToRetrieveMetadata::mimeType($path, 'Missing content_type metadata.');
        }

        return new FileAttributes(
            $path,
            isset($info['size']) ? (int) $info['size'] : null,
            null,
            $this->parseTimestamp($info['last_modified'] ?? null),
            $mimeType,
        );
    }

    public function lastModified(string $path): FileAttributes
    {
        $info = $this->requireObjectInfo($path, 'last_modified');
        $timestamp = $this->parseTimestamp($info['last_modified'] ?? null);
        if ($timestamp === null) {
            throw UnableToRetrieveMetadata::lastModified($path, 'Missing last_modified metadata.');
        }

        return new FileAttributes($path, null, null, $timestamp);
    }

    public function fileSize(string $path): FileAttributes
    {
        $info = $this->requireObjectInfo($path, 'file_size');
        if (! isset($info['size'])) {
            throw UnableToRetrieveMetadata::fileSize($path, 'Missing size metadata.');
        }

        return new FileAttributes($path, (int) $info['size']);
    }

    public function listContents(string $path, bool $deep): iterable
    {
        return [];
    }

    public function move(string $source, string $destination, Config $config): void
    {
        try {
            $this->copy($source, $destination, $config);
            $this->delete($source);
        } catch (Throwable $exception) {
            throw UnableToMoveFile::fromLocationTo($source, $destination, $exception);
        }
    }

    public function copy(string $source, string $destination, Config $config): void
    {
        try {
            $contents = $this->read($source);
            $info = $this->fetchObjectInfo($source);
            $mimeType = is_string($info['content_type'] ?? null) ? $info['content_type'] : null;
            $copyConfig = $mimeType ? $config->extend(['mimetype' => $mimeType]) : $config;
            $this->write($destination, $contents, $copyConfig);
        } catch (Throwable $exception) {
            throw UnableToCopyFile::fromLocationTo($source, $destination, $exception);
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    private function fetchObjectInfo(string $path): ?array
    {
        $objectKey = $this->prefixedKey($path);

        try {
            $response = $this->client()->get($this->objectInfoUrl($objectKey));
        } catch (Throwable) {
            return null;
        }

        if ($response->status() === 404) {
            return null;
        }

        if (! $response->successful()) {
            return null;
        }

        $payload = $response->json();

        return is_array($payload) ? $payload : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function requireObjectInfo(string $path, string $type): array
    {
        $info = $this->fetchObjectInfo($path);
        if ($info === null) {
            throw match ($type) {
                'mime_type' => UnableToRetrieveMetadata::mimeType($path, 'Object not found.'),
                'file_size' => UnableToRetrieveMetadata::fileSize($path, 'Object not found.'),
                default => UnableToRetrieveMetadata::lastModified($path, 'Object not found.'),
            };
        }

        return $info;
    }

    private function client()
    {
        return Http::timeout($this->timeoutSeconds)
            ->acceptJson()
            ->withToken($this->apiKey);
    }

    private function objectUrl(string $objectKey): string
    {
        return $this->baseUrl.'/object/'.rawurlencode($this->bucket).'/'.$this->encodePath($objectKey);
    }

    private function objectInfoUrl(string $objectKey): string
    {
        return $this->baseUrl.'/object/info/authenticated/'.rawurlencode($this->bucket).'/'.$this->encodePath($objectKey);
    }

    private function prefixedKey(string $path): string
    {
        $normalized = ltrim(str_replace('\\', '/', $path), '/');
        if ($this->prefix === '') {
            return $normalized;
        }

        return $normalized === '' ? $this->prefix : $this->prefix.'/'.$normalized;
    }

    private function encodePath(string $path): string
    {
        $segments = array_filter(explode('/', ltrim($path, '/')), static fn (string $s): bool => $s !== '');

        return implode('/', array_map('rawurlencode', $segments));
    }

    private function detectMimeType(string $contents, Config $config): string
    {
        $configured = $config->get('mimetype') ?? $config->get('ContentType');
        if (is_string($configured) && trim($configured) !== '') {
            return trim($configured);
        }

        if (class_exists(\finfo::class) && $contents !== '') {
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $detected = $finfo->buffer($contents);
            if (is_string($detected) && $detected !== '') {
                return $detected;
            }
        }

        return 'application/octet-stream';
    }

    private function parseTimestamp(mixed $value): ?int
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        $parsed = strtotime($value);

        return $parsed === false ? null : $parsed;
    }
}
