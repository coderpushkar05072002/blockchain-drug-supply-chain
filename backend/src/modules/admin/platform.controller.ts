import { Controller, Get, Patch } from '@nestjs/common';
import { Roles } from '@/common/decorators/auth.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import {
  BodyValidator,
  ParamValidator,
  QueryValidator,
} from '@/common/decorators/validator.decorator';
import {
  idParamSchema,
  paginationQuerySchema,
} from '@/common/validation/query.zod';
import type { PaginationQuery } from '@/common/validation/query.zod';
import { BaseController } from '@/modules/_api/base.controller';
import { PlatformService } from '@/modules/admin/platform.service';
import {
  adminInventoryQuerySchema,
  adminOrgScopedListQuerySchema,
  adminRecordQuerySchema,
  alertListQuerySchema,
  alertUpdateSchema,
  auditListQuerySchema,
  iotReadingsQuerySchema,
  scanQuerySchema,
  updateUserSchema,
  userListQuerySchema,
} from '@/common/validation/_index.zod';
import type {
  AdminInventoryQuery,
  AdminOrgScopedListQuery,
  AdminRecordQuery,
  AlertListQuery,
  AlertUpdateInput,
  AuditListQuery,
  IotReadingsQuery,
  ScanQuery,
  UpdateUserInput,
  UserListQuery,
} from '@/common/validation/_index.zod';
import { UserRoleEnum } from '@/types/auth.type';
import type { IUserToken } from '@/types/auth.type';

@Controller()
@Roles(UserRoleEnum.SUPER_ADMIN)
export class PlatformController extends BaseController {
  constructor(private readonly platform: PlatformService) {
    super();
  }

  @Get('dashboard')
  async dashboard() {
    const data = await this.platform.dashboard();
    return this.ok({ data });
  }

  @Get('users')
  async users(@QueryValidator(userListQuerySchema) query: UserListQuery) {
    const data = await this.platform.users(query);
    return this.ok({ data });
  }

  @Get('users/:id')
  async user(@ParamValidator(idParamSchema) params: { id: string }) {
    const data = await this.platform.user(params.id);
    return this.ok({ data });
  }

  @Patch('users/:id')
  async updateUser(
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(updateUserSchema) body: UpdateUserInput,
  ) {
    const user = await this.platform.updateUser(params.id, body);
    return this.ok({ message: 'User updated.', data: { user } });
  }

  @Get('audit')
  async audit(@QueryValidator(auditListQuerySchema) query: AuditListQuery) {
    const data = await this.platform.audit(query);
    return this.ok({ data });
  }

  @Get('drugs')
  async drugs(
    @QueryValidator(adminOrgScopedListQuerySchema) query: AdminOrgScopedListQuery,
  ) {
    const data = await this.platform.drugs(query);
    return this.ok({ data });
  }

  @Get('drugs/:id')
  async drug(@ParamValidator(idParamSchema) params: { id: string }) {
    const drug = await this.platform.drug(params.id);
    return this.ok({ data: { drug } });
  }

  @Get('batches')
  async batches(
    @QueryValidator(adminOrgScopedListQuerySchema) query: AdminOrgScopedListQuery,
  ) {
    const data = await this.platform.batches(query);
    return this.ok({ data });
  }

  @Get('batches/:id')
  async batch(@ParamValidator(idParamSchema) params: { id: string }) {
    const batch = await this.platform.batch(params.id);
    return this.ok({ data: { batch } });
  }

  @Get('shipments')
  async shipments(
    @QueryValidator(adminOrgScopedListQuerySchema) query: AdminOrgScopedListQuery,
  ) {
    const data = await this.platform.shipments(query);
    return this.ok({ data });
  }

  @Get('shipments/:id')
  async shipment(@ParamValidator(idParamSchema) params: { id: string }) {
    const shipment = await this.platform.shipment(params.id);
    return this.ok({ data: { shipment } });
  }

  @Get('conditions')
  async conditions(
    @QueryValidator(adminRecordQuerySchema) query: AdminRecordQuery,
  ) {
    const data = await this.platform.conditions(query);
    return this.ok({ data });
  }

  @Get('storage')
  async storage(
    @QueryValidator(adminRecordQuerySchema) query: AdminRecordQuery,
  ) {
    const data = await this.platform.storage(query);
    return this.ok({ data });
  }

  @Get('alerts')
  async alerts(@QueryValidator(alertListQuerySchema) query: AlertListQuery) {
    const data = await this.platform.alerts(query);
    return this.ok({ data });
  }

  @Get('inventory')
  async inventory(
    @QueryValidator(adminInventoryQuerySchema) query: AdminInventoryQuery,
  ) {
    const data = { items: await this.platform.inventory(query.orgId) };
    return this.ok({ data });
  }

  @Get('scan')
  async scan(@QueryValidator(scanQuerySchema) query: ScanQuery) {
    const data = await this.platform.scan(query.identifier);
    return this.ok({ data });
  }

  @Patch('alerts/:id')
  async updateAlert(
    @CurrentUser() user: IUserToken,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(alertUpdateSchema) body: AlertUpdateInput,
  ) {
    const alert = await this.platform.updateAlert(user.id, params.id, body);
    return this.ok({ message: 'Alert updated.', data: { alert } });
  }

  @Get('ledger')
  async ledger(@QueryValidator(paginationQuerySchema) query: PaginationQuery) {
    const data = await this.platform.ledger(query);
    return this.ok({ data });
  }

  @Get('iot-readings')
  async iotReadings(
    @QueryValidator(iotReadingsQuerySchema) query: IotReadingsQuery,
  ) {
    const data = await this.platform.iotReadings(query);
    return this.ok({ data });
  }
}
