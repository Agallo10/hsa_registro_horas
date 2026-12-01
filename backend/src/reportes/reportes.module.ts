import { Module } from '@nestjs/common';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';
import { ReportesService } from './reportes.service.js';
import { ReportesController } from './reportes.controller.js';

@Module({
  imports: [ConfiguracionModule],
  providers: [ReportesService],
  controllers: [ReportesController],
})
export class ReportesModule {}
