import { Module } from '@nestjs/common';
import { InvitationModule } from '@/modules/invitation/invitation.module';
import { IotModule } from '@/modules/iot/iot.module';
import { BatchService } from '@/modules/org/batch.service';
import { ConditionService } from '@/modules/org/condition.service';
import { DrugService } from '@/modules/org/drug.service';
import {
  BatchController,
  ConditionController,
  DrugController,
  InventoryController,
  InvitationController,
  OrgAlertController,
  OrgAuditController,
  OrgDashboardController,
  OrgIotReadingsController,
  OrgLedgerController,
  RecipientsController,
  ScanController,
  ShipmentController,
  StorageController,
  TeamController,
} from '@/modules/org/org.controllers';
import { OrgReadService } from '@/modules/org/read.service';
import { ShipmentService } from '@/modules/org/shipment.service';
import { TeamService } from '@/modules/org/team.service';
import { CommonModule } from '@/modules/_api/common.module';
import { ComplianceModule } from '@/modules/_api/compliance.module';
import { BlockchainModule } from '@/modules/blockchain/blockchain.module';

@Module({
  imports: [
  CommonModule,
  ComplianceModule,
  InvitationModule,
  IotModule,
  BlockchainModule,
],
  controllers: [
    TeamController,
    InvitationController,
    DrugController,
    BatchController,
    ShipmentController,
    ConditionController,
    StorageController,
    InventoryController,
    OrgAlertController,
    OrgAuditController,
    ScanController,
    OrgDashboardController,
    OrgLedgerController,
    OrgIotReadingsController,
    RecipientsController,
  ],
  providers: [
    TeamService,
    DrugService,
    ConditionService,
    BatchService,
    ShipmentService,
    OrgReadService,
  ],
})
export class OrgModule {}
