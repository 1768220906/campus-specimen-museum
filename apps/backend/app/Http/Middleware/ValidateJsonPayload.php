<?php

namespace App\Http\Middleware;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ValidateJsonPayload
{
    public function handle(Request $request, Closure $next): Response
    {
        if (
            in_array($request->method(), ['POST', 'PUT', 'PATCH'], true)
            && $request->isJson()
        ) {
            $content = trim($request->getContent());
            if ($content !== '') {
                json_decode($content, true);
                if (json_last_error() !== JSON_ERROR_NONE) {
                    throw ApiException::fromCode(ErrorCode::BAD_REQUEST);
                }
            }
        }

        return $next($request);
    }
}
