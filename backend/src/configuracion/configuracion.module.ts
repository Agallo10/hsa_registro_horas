import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfiguracionClasificacion } from './configuracion-clasificacion.entity.js';
import { Festivo } from './festivo.entity.js';
import { ConfiguracionController } from './configuracion.controller.js';
import { ConfiguracionService } from './configuracion.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([ConfiguracionClasificacion, Festivo]),
  ],
  controllers: [ConfiguracionController],
  providers: [ConfiguracionService],
  exports: [ConfiguracionService],
})
export class ConfiguracionModule {}
