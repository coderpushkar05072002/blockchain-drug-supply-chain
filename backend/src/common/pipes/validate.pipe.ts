import {
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ZodType } from 'zod';
import { type ValidatorType } from '@/common/decorators/validator.decorator';
import { prettifyError } from '@/common/validation/validate.zod';

@Injectable()
export class ValidatePipe implements PipeTransform {
  constructor(
    private schema: ZodType,
    private type: ValidatorType = 'body',
  ) {}

  transform(value: any) {
    const result = this.schema.safeParse(value);

    // If validation fails
    if (!result.success) {
      throw new UnprocessableEntityException(
        prettifyError(result.error, this.type)[0],
      );
    }

    // If validation passes
    return result.data;
  }
}
