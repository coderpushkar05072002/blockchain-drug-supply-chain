import { ZodType } from 'zod';
import { Body, Param, Query } from '@nestjs/common';
import { ValidatePipe } from '@/common/pipes/validate.pipe';

// Validator Type
export type ValidatorType = 'body' | 'query' | 'param' | 'ws';

// Body Validator Decorator
export function BodyValidator(schema: ZodType): ParameterDecorator {
  return Body(new ValidatePipe(schema, 'body'));
}

// Query Validator Decorator
export function QueryValidator(schema: ZodType): ParameterDecorator {
  return Query(new ValidatePipe(schema, 'query'));
}

// Param Validator Decorator
export function ParamValidator(schema: ZodType): ParameterDecorator {
  return Param(new ValidatePipe(schema, 'param'));
}
