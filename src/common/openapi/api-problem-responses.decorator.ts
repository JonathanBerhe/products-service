import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { PROBLEM_CONTENT_TYPE, ProblemDetailsDto } from '../errors/problem-details.js';

const DEFAULT_DESCRIPTIONS: Record<number, string> = {
  400: 'The request is invalid. `errors` lists each invalid field.',
  401: 'The access token is missing, invalid or expired.',
  403: 'The access token does not have the required scope.',
  404: 'The product does not exist.',
  409: 'The request conflicts with the current state of the product.',
  422: 'The request breaks a business rule.',
  429: 'Too many requests. Wait for the number of seconds in the Retry-After header.',
  503: 'The database is temporarily unavailable.',
};

/** Documents RFC 9457 error responses: `@ApiProblemResponses(400, 401, [409, 'Custom text'])`. */
export function ApiProblemResponses(...responses: Array<number | [number, string]>) {
  return applyDecorators(
    ApiExtraModels(ProblemDetailsDto),
    ...responses.map((response) => {
      const [status, description] = Array.isArray(response)
        ? response
        : [response, DEFAULT_DESCRIPTIONS[response] ?? 'Error.'];
      return ApiResponse({
        status,
        description,
        content: { [PROBLEM_CONTENT_TYPE]: { schema: { $ref: getSchemaPath(ProblemDetailsDto) } } },
      });
    }),
  );
}
