import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export interface FieldError {
  /** Path of the invalid field, for example `price` or `items[0].quantity`. */
  field: string;
  message: string;
}

/** Error body of every failed request, as defined by RFC 9457 "Problem Details for HTTP APIs". */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  requestId?: string;
  traceId?: string;
  errors?: FieldError[];
  [extension: string]: unknown;
}

export class FieldErrorDto implements FieldError {
  @ApiProperty({ example: 'price' })
  field: string;

  @ApiProperty({
    example: 'price must be a number >= 0 with at most 2 decimal places, for example 24.99',
  })
  message: string;
}

/** OpenAPI description of {@link ProblemDetails}. */
export class ProblemDetailsDto implements ProblemDetails {
  [extension: string]: unknown;

  @ApiProperty({
    example: 'about:blank',
    description: 'Problem type. "about:blank" means the HTTP status code says it all.',
  })
  type: string;

  @ApiProperty({ example: 'Not Found', description: 'Short summary: the HTTP status phrase.' })
  title: string;

  @ApiProperty({ example: 404 })
  status: number;

  @ApiProperty({
    example: 'Product 42 does not exist.',
    description: 'Explanation of this occurrence.',
  })
  detail: string;

  @ApiProperty({
    example: '/api/v1/products/42',
    description: 'Request path that caused the problem.',
  })
  instance: string;

  @ApiProperty({
    example: 'PRODUCT_NOT_FOUND',
    description: 'Stable machine-readable error code. Clients branch on this value.',
  })
  code: string;

  @ApiPropertyOptional({
    example: '6f1c2a4e-1d6b-4f3e-9d43-2a7e1b0c9f11',
    description: 'Value of the X-Request-Id response header. Quote it when you report a problem.',
  })
  requestId?: string;

  @ApiPropertyOptional({
    example: '4bf92f3577b34da6a3ce929d0e0e4736',
    description: 'OpenTelemetry trace id, when tracing is on.',
  })
  traceId?: string;

  @ApiPropertyOptional({
    type: [FieldErrorDto],
    description: 'Present on validation errors (400).',
  })
  errors?: FieldErrorDto[];
}
