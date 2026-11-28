import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

// Config Module
@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
    }),
  ],
})
export class AppConfigModule {}
