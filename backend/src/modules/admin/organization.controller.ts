import { Controller, Get, Patch, Post } from '@nestjs/common';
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
import { OrganizationAdminService } from '@/modules/admin/organization.service';
import { PlatformService } from '@/modules/admin/platform.service';
import {
  assignOrgAdminSchema,
  createOrganizationSchema,
  organizationListQuerySchema,
  updateOrganizationStatusSchema,
} from '@/common/validation/_index.zod';
import type {
  AssignOrgAdminInput,
  CreateOrganizationInput,
  OrganizationListQuery,
  UpdateOrganizationStatusInput,
} from '@/common/validation/_index.zod';
import { UserRoleEnum } from '@/types/auth.type';
import type { IUserToken } from '@/types/auth.type';

@Controller('organizations')
@Roles(UserRoleEnum.SUPER_ADMIN)
export class OrganizationAdminController extends BaseController {
  constructor(
    private readonly organizations: OrganizationAdminService,
    private readonly platform: PlatformService,
  ) {
    super();
  }

  @Post()
  async create(
    @CurrentUser() user: IUserToken,
    @BodyValidator(createOrganizationSchema) body: CreateOrganizationInput,
  ) {
    const organization = await this.organizations.create(user.id, body);
    return this.ok({
      statusCode: 201,
      message: 'Organization created.',
      data: { organization },
    });
  }

  @Get()
  async list(
    @QueryValidator(organizationListQuerySchema) query: OrganizationListQuery,
  ) {
    const data = await this.organizations.list(query);
    return this.ok({ data });
  }

  @Get(':id')
  async get(@ParamValidator(idParamSchema) params: { id: string }) {
    const organization = await this.organizations.get(params.id);
    return this.ok({ data: { organization } });
  }

  @Patch(':id/status')
  async updateStatus(
    @CurrentUser() user: IUserToken,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(updateOrganizationStatusSchema)
    body: UpdateOrganizationStatusInput,
  ) {
    const organization = await this.organizations.updateStatus(
      user.id,
      params.id,
      body,
    );
    return this.ok({ message: 'Organization status updated.', data: { organization } });
  }

  @Post(':id/admins')
  async assignAdmin(
    @CurrentUser() user: IUserToken,
    @ParamValidator(idParamSchema) params: { id: string },
    @BodyValidator(assignOrgAdminSchema) body: AssignOrgAdminInput,
  ) {
    const invitation = await this.organizations.assignAdmin(
      user.id,
      params.id,
      body,
    );
    return this.ok({
      statusCode: 201,
      message: 'Organization admin invited.',
      data: { invitation },
    });
  }

  @Get(':id/members')
  async members(
    @ParamValidator(idParamSchema) params: { id: string },
    @QueryValidator(paginationQuerySchema) query: PaginationQuery,
  ) {
    const data = await this.platform.orgMembers(params.id, query);
    return this.ok({ data });
  }
}
