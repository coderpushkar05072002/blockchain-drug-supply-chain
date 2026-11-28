import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AppConfigModule } from './config/config.module.js';
import { CommonModule } from './modules/_api/common.module.js';
import { ApiModule } from './modules/_api/api.module.js';
import { RouterModule } from '@nestjs/core';
import { ApiRouteTree } from './modules/_api/tree.route.js';
import { SuperAdminSeedService } from './db/seed.service.js';
import { BlockchainModule } from './modules/blockchain/blockchain.module.js';

@Module({
  imports: [
  AppConfigModule,
  CommonModule,
  ApiModule,
  BlockchainModule,

  // Router Module
  RouterModule.register([
    {
      path: 'api',
      module: ApiModule,
      children: ApiRouteTree,
    },
  ]),
],
  controllers: [AppController],
  providers: [AppService, SuperAdminSeedService],
})
export class AppModule {}
