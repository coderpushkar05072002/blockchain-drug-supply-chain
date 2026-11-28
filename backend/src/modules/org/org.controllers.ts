import { Controller, Delete, Get, Patch, Post, Put } from '@nestjs/common';
import {
  OrgRoles,
  OrgScoped,
  OrgTypes,
  RequiresApprovedOrg,
} from '@/common/decorators/auth.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { CurrentOrg } from '@/common/decorators/org.decorator';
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
import {
  alertListQuerySchema,
  alertStatusSchema,
  auditListQuerySchema,
  batchListQuerySchema,
  batchSchema,
  breachSchema,
  conditionSchema,
  dispatchSchema,
  drugSchema,
  drugUpdateSchema,
  inviteSchema,
  iotReadingsQuerySchema,
  membershipUpdateSchema,
  mismatchSchema,
  receiveSchema,
  recordQuerySchema,
  scanQuerySchema,
  shipmentListQuerySchema,
  storageSchema,
  transferSchema,
} from '@/common/validation/_index.zod';
import type {
  AlertListQuery,
  AlertStatusInput,
  AuditListQuery,
  BatchInput,
  BatchListQuery,
  BreachInput,
  ConditionInput,
  DispatchInput,
  DrugInput,
  DrugUpdateInput,
  InviteInput,
  IotReadingsQuery,
  MembershipUpdateInput,
  MismatchInput,
  ReceiveInput,
  RecordQuery,
  ScanQuery,
  ShipmentListQuery,
  StorageInput,
  TransferInput,
} from '@/common/validation/_index.zod';
import { BaseController } from '@/modules/_api/base.controller';
import { BatchService } from '@/modules/org/batch.service';
import { DrugService } from '@/modules/org/drug.service';
import { OrgReadService } from '@/modules/org/read.service';
import { ShipmentService } from '@/modules/org/shipment.service';
import { TeamService } from '@/modules/org/team.service';
import { IotService } from '@/modules/iot/iot.service';
import { MembershipRoleEnum } from '@/types/auth.type';
import type { IUserToken } from '@/types/auth.type';
import type { IOrgContext } from '@/types/org.type';

@Controller('team')
@OrgScoped()
@OrgRoles(MembershipRoleEnum.ORG_ADMIN)
export class TeamController extends BaseController {
  constructor(private readonly team: TeamService) {
    super();
  }

  @Get()
  async members(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(paginationQuerySchema) query: PaginationQuery,
  ) {
    return this.ok({ data: await this.team.members(current.org.id, query) });
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(membershipUpdateSchema) body: MembershipUpdateInput,
  ) {
    const membership = await this.team.updateMember(
      user.id,
      current.org,
      params.id,
      body,
    );
    return this.ok({ message: 'Membership updated.', data: { membership } });
  }
}

@Controller('invitations')
@OrgScoped()
@OrgRoles(MembershipRoleEnum.ORG_ADMIN)
export class InvitationController extends BaseController {
  constructor(private readonly team: TeamService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(paginationQuerySchema) query: PaginationQuery,
  ) {
    return this.ok({
      data: await this.team.listInvitations(current.org.id, query),
    });
  }

  @Post()
  async create(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(inviteSchema) body: InviteInput,
  ) {
    const invitation = await this.team.invite(user.id, current.org, body);
    return this.ok({
      statusCode: 201,
      message: 'Invitation created.',
      data: { invitation },
    });
  }

  @Post(':id/revoke')
  async revoke(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    const invitation = await this.team.revoke(user.id, current.org, params.id);
    return this.ok({ message: 'Invitation revoked.', data: { invitation } });
  }
}

@Controller('drugs')
@OrgScoped()
@OrgTypes('manufacturer')
export class DrugController extends BaseController {
  constructor(private readonly drugs: DrugService) {
    super();
  }

  @Post()
  @RequiresApprovedOrg()
  async create(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(drugSchema) body: DrugInput,
  ) {
    const drug = await this.drugs.create(user.id, current.org.id, body);
    return this.ok({
      statusCode: 201,
      message: 'Drug created.',
      data: { drug },
    });
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(paginationQuerySchema) query: PaginationQuery,
  ) {
    return this.ok({ data: await this.drugs.list(current.org.id, query) });
  }

  @Get(':id')
  async get(
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    const drug = await this.drugs.get(current.org.id, params.id);
    return this.ok({ data: { drug } });
  }

  @Patch(':id')
  @RequiresApprovedOrg()
  async update(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(drugUpdateSchema) body: DrugUpdateInput,
  ) {
    const drug = await this.drugs.update(
      user.id,
      current.org.id,
      params.id,
      body,
    );
    return this.ok({ message: 'Drug updated.', data: { drug } });
  }

  @Delete(':id')
  @RequiresApprovedOrg()
  async remove(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    await this.drugs.remove(user.id, current.org.id, params.id);
    return this.ok({ message: 'Drug deleted.', data: {} });
  }
}

@Controller('batches')
@OrgScoped()
export class BatchController extends BaseController {
  constructor(private readonly batches: BatchService) {
    super();
  }

  @Post()
  @OrgTypes('manufacturer')
  @RequiresApprovedOrg()
  async create(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(batchSchema) body: BatchInput,
  ) {
    const batch = await this.batches.create(user.id, current.org, body);
    return this.ok({
      statusCode: 201,
      message: 'Batch created.',
      data: { batch },
    });
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(batchListQuerySchema) query: BatchListQuery,
  ) {
    return this.ok({ data: await this.batches.list(current.org.id, query) });
  }

  @Get(':id')
  async get(
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    return this.ok({ data: await this.batches.get(current.org.id, params.id) });
  }

  @Post(':id/blockchain/reconcile')
  @OrgTypes('manufacturer')
  @RequiresApprovedOrg()
  async reconcileBlockchain(
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    const result = await this.batches.reconcileBatchBlockchain(
      current.org.id,
      params.id,
    );

    return this.ok({
      message: 'Blockchain transaction status checked.',
      data: { result },
    });
  }


  @Post(':id/dispatch')
  @OrgTypes('manufacturer', 'distributor')
  @RequiresApprovedOrg()
  async dispatch(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(dispatchSchema) body: DispatchInput,
  ) {
    const shipment = await this.batches.dispatch(
      user.id,
      current.org,
      params.id,
      body,
    );
    return this.ok({
      statusCode: 201,
      message: 'Shipment dispatched.',
      data: { shipment },
    });
  }

  @Post(':id/transfer')
  @OrgTypes('manufacturer', 'distributor')
  @RequiresApprovedOrg()
  async transfer(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(transferSchema) body: TransferInput,
  ) {
    const batch = await this.batches.transfer(
      user.id,
      current.org,
      params.id,
      body,
    );
    return this.ok({ message: 'Custody transferred.', data: { batch } });
  }
}

@Controller('shipments')
@OrgScoped()
export class ShipmentController extends BaseController {
  constructor(private readonly shipments: ShipmentService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(shipmentListQuerySchema) query: ShipmentListQuery,
  ) {
    return this.ok({ data: await this.shipments.list(current.org.id, query) });
  }

  @Get(':id')
  async get(
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    const shipment = await this.shipments.get(current.org.id, params.id);
    return this.ok({ data: { shipment } });
  }

  @Post(':id/receive')
  @OrgTypes('distributor', 'retailer')
  @RequiresApprovedOrg()
  async receive(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(receiveSchema) body: ReceiveInput,
  ) {
    const shipment = await this.shipments.receive(
      user.id,
      current.org,
      params.id,
      body,
    );
    return this.ok({ message: 'Shipment received.', data: { shipment } });
  }

  @Post(':id/mismatch')
  @OrgTypes('distributor', 'retailer')
  @RequiresApprovedOrg()
  async mismatch(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(mismatchSchema) body: MismatchInput,
  ) {
    const mismatch = await this.shipments.mismatch(
      user.id,
      current.org,
      params.id,
      body,
    );
    return this.ok({
      statusCode: 201,
      message: 'Mismatch reported.',
      data: { mismatch },
    });
  }

  @Post(':id/cancel')
  @OrgTypes('manufacturer', 'distributor')
  @RequiresApprovedOrg()
  async cancel(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
  ) {
    const shipment = await this.shipments.cancel(
      user.id,
      current.org,
      params.id,
    );
    return this.ok({ message: 'Shipment cancelled.', data: { shipment } });
  }
}

@Controller('conditions')
@OrgScoped()
export class ConditionController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(recordQuerySchema) query: RecordQuery,
  ) {
    return this.ok({
      data: await this.reads.listConditions(current.org.id, query),
    });
  }

  @Post()
  @RequiresApprovedOrg()
  async create(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(conditionSchema) body: ConditionInput,
  ) {
    const condition = await this.reads.recordCondition(
      user.id,
      current.org,
      body,
    );
    return this.ok({
      statusCode: 201,
      message: 'Condition recorded.',
      data: { condition },
    });
  }

  @Post('breach')
  @RequiresApprovedOrg()
  async breach(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(breachSchema) body: BreachInput,
  ) {
    const condition = await this.reads.recordCondition(
      user.id,
      current.org,
      body,
      true,
      body.note,
    );
    return this.ok({
      statusCode: 201,
      message: 'Condition breach reported.',
      data: { condition },
    });
  }
}

@Controller('storage')
@OrgScoped()
export class StorageController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(recordQuerySchema) query: RecordQuery,
  ) {
    return this.ok({ data: await this.reads.storage(current.org.id, query) });
  }

  @Put()
  @RequiresApprovedOrg()
  async update(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @BodyValidator(storageSchema) body: StorageInput,
  ) {
    const storage = await this.reads.updateStorage(user.id, current.org, body);
    return this.ok({ message: 'Storage updated.', data: { storage } });
  }
}

@Controller('inventory')
@OrgScoped()
export class InventoryController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(@CurrentOrg() current: IOrgContext) {
    const items = await this.reads.inventory(current.org.id);
    return this.ok({ data: { items } });
  }
}

@Controller('alerts')
@OrgScoped()
export class OrgAlertController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(alertListQuerySchema) query: AlertListQuery,
  ) {
    return this.ok({ data: await this.reads.alerts(current.org.id, query) });
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: IUserToken,
    @CurrentOrg() current: IOrgContext,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(alertStatusSchema) body: AlertStatusInput,
  ) {
    const alert = await this.reads.updateAlert(
      user.id,
      current.org.id,
      params.id,
      body,
    );
    return this.ok({ message: 'Alert updated.', data: { alert } });
  }
}

@Controller('audit')
@OrgScoped()
export class OrgAuditController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(auditListQuerySchema) query: AuditListQuery,
  ) {
    return this.ok({ data: await this.reads.audit(current.org.id, query) });
  }
}

@Controller('scan')
@OrgScoped()
export class ScanController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async scan(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(scanQuerySchema) query: ScanQuery,
  ) {
    return this.ok({ data: await this.reads.scan(current.org.id, query) });
  }
}

@Controller('dashboard')
@OrgScoped()
export class OrgDashboardController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async dashboard(@CurrentOrg() current: IOrgContext) {
    return this.ok({ data: await this.reads.dashboard(current.org.id) });
  }
}

@Controller('ledger')
@OrgScoped()
export class OrgLedgerController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async ledger(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(paginationQuerySchema) query: PaginationQuery,
  ) {
    return this.ok({ data: await this.reads.ledger(current.org.id, query) });
  }
}

@Controller('iot-readings')
@OrgScoped()
export class OrgIotReadingsController extends BaseController {
  constructor(private readonly iot: IotService) {
    super();
  }

  @Get()
  async list(
    @CurrentOrg() current: IOrgContext,
    @QueryValidator(iotReadingsQuerySchema) query: IotReadingsQuery,
  ) {
    return this.ok({ data: await this.iot.listByOrg(current.org.id, query) });
  }
}

@Controller('recipients')
@OrgScoped()
export class RecipientsController extends BaseController {
  constructor(private readonly reads: OrgReadService) {
    super();
  }

  @Get()
  async list(@CurrentOrg() current: IOrgContext) {
    const recipients = await this.reads.recipients(current.org.id);
    return this.ok({ data: { items: recipients } });
  }
}
