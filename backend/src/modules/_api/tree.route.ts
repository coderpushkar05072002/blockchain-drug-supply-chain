import { RouteTree } from '@nestjs/core';
import { AdminModule } from '@/modules/admin/admin.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { IotModule } from '@/modules/iot/iot.module';
import { OrgModule } from '@/modules/org/org.module';
import { PublicModule } from '@/modules/public/public.module';

export const ApiRouteTree: RouteTree[] = [
  { path: 'auth', module: AuthModule },
  { path: 'admin', module: AdminModule },
  { path: 'org', module: OrgModule },
  { path: 'public', module: PublicModule },
  { path: 'iot', module: IotModule },
];
