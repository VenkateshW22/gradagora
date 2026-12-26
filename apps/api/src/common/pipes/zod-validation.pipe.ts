import { Injectable, PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, output } from 'zod';

@Injectable()
export class ZodValidationPipe<T extends ZodTypeAny> implements PipeTransform<unknown, output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): output<T> {
    return this.schema.parse(value);
  }
}
