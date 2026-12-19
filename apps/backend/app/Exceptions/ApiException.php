<?php

namespace App\Exceptions;

use App\Enums\ErrorCode;
use RuntimeException;
use Throwable;

class ApiException extends RuntimeException
{
    public function __construct(
        public readonly ErrorCode $errorCode,
        ?string $message = null,
        public readonly mixed $data = null,
        ?Throwable $previous = null,
    ) {
        parent::__construct(
            $message ?? $errorCode->defaultMessage(),
            $errorCode->value,
            $previous,
        );
    }

    public static function fromCode(ErrorCode $errorCode, ?string $message = null, mixed $data = null): self
    {
        return new self($errorCode, $message, $data);
    }

    public function httpStatus(): int
    {
        return $this->errorCode->httpStatus();
    }
}
