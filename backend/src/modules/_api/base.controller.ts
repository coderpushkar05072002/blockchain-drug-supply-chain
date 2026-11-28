import { Logger } from '@nestjs/common';
import { errorMessage } from '@/utils/helper.utils';
import { ApiSuccessResponse } from '@/types/api.type';

// Base Controller
export abstract class BaseController {
  protected readonly logger: Logger;

  constructor() {
    this.logger = new Logger(this.constructor.name);
  }

  // Success Response
  protected ok({
    success = true,
    statusCode = 200,
    message = 'Operation Successful.',
    data = {},
  }: ApiSuccessResponse) {
    return {
      success,
      statusCode,
      message,
      data,
    };
  }

  /**
   * Utility references exposed through the base controller.
   *
   * These methods are aliases to shared helper utilities. They are referenced
   * here so subclasses can use them directly (via `this.*`) without repeatedly
   * importing the same helpers in every controller.
   *
   * Purpose:
   * - Reduce repetitive imports across controllers
   * - Provide a consistent utility access layer
   * - Keep commonly used helpers centralized in the base controller
   */
  protected errorMessage = errorMessage;
}
