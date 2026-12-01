import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/role.enum.js';
import { ConfiguracionService } from './configuracion.service.js';
import {
  CreateFestivoDto,
  QueryFestivoDto,
  UpdateFestivoDto,
} from './dto/festivo.dto.js';
import { ReglasDto } from './dto/reglas.dto.js';

@Controller('configuracion')
@Roles(Role.Administrador)
export class ConfiguracionController {
  constructor(private readonly configuracionService: ConfiguracionService) {}

  @Get('reglas')
  async reglas() {
    return {
      actual: await this.configuracionService.getReglasActuales(),
      versiones: await this.configuracionService.listReglas(),
    };
  }

  @Post('reglas')
  async saveReglas(@Body() dto: ReglasDto) {
    return this.configuracionService.saveReglas(dto);
  }

  @Get('festivos')
  async festivos(@Query() query: QueryFestivoDto) {
    return this.configuracionService.getFestivos(query.year);
  }

  @Post('festivos')
  async addFestivo(@Body() dto: CreateFestivoDto) {
    return this.configuracionService.addFestivo(dto);
  }

  @Patch('festivos/:id')
  async updateFestivo(
    @Param('id') id: string,
    @Body() dto: UpdateFestivoDto,
  ) {
    return this.configuracionService.updateFestivo(id, dto);
  }

  @Delete('festivos/:id')
  async deactivateFestivo(@Param('id') id: string) {
    return this.configuracionService.deactivateFestivo(id);
  }
}
