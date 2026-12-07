import { applyDecorators, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { ValidateIf } from 'class-validator';
import { MAX_IMAGE_BYTES } from '../domain/image-store';

/**
 * The field may be left out, but not sent as null (for columns that cannot be empty).
 * Use class-validator's IsOptional for fields where null means "clear it".
 */
export const Optional = (): PropertyDecorator =>
  ValidateIf((_object, value) => value !== undefined);

/** `?onSale=true` → true; anything else → false; missing stays undefined. */
export const QueryBoolean = (): PropertyDecorator =>
  Transform(({ value }) => (value === undefined ? undefined : value === true || value === 'true'));

/** Trims strings (other values untouched). */
export const Trim = (): PropertyDecorator =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** One picture in the `file` field of a multipart body (JPEG, PNG or WebP, up to 8 MB). */
export const ImageUpload = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    Throttle({ default: { limit: 30, ttl: 60_000 } }),
    UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } })),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: ['file'],
        properties: { file: { type: 'string', format: 'binary' } },
      },
    }),
  );
