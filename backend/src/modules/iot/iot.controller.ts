import { Controller, Get, Post } from '@nestjs/common';
import { Public } from '@/common/decorators/auth.decorator';
import {
  BodyValidator,
  ParamValidator,
  QueryValidator,
} from '@/common/decorators/validator.decorator';
import { BaseController } from '@/modules/_api/base.controller';
import { IotService } from './iot.service';
import {
  iotReadingBodySchema,
  iotReadingsQuerySchema,
  batchNoParamSchema,
  type IotReadingBody,
  type IotReadingsQuery,
  type BatchNoParam,
} from '@/common/validation/iot.zod';

@Controller()
@Public()
export class IotController extends BaseController {
  constructor(private readonly iotService: IotService) {
    super();
  }

  @Post('readings')
  async createReading(
    @BodyValidator(iotReadingBodySchema) body: IotReadingBody,
  ) {
    const reading = await this.iotService.createReading(body);
    return this.ok({ message: 'Reading recorded.', data: { reading } });
  }

  @Get('readings/:batchNo')
  async getByBatchNo(
    @ParamValidator(batchNoParamSchema) params: BatchNoParam,
    @QueryValidator(iotReadingsQuerySchema) query: IotReadingsQuery,
  ) {
    const result = await this.iotService.getByBatchNo(params.batchNo, query);
    return this.ok({ data: result });
  }
}
