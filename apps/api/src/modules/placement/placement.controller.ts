import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CreateDriveDtoSchema,
  UpdateDriveStatusDtoSchema,
  type CreateDriveDto,
  type DriveApplicationResponseDto,
  type DriveDetailDto,
  type DriveListItemDto,
  type UpdateDriveStatusDto,
} from '@gradagora/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PlacementService } from './placement.service';

@ApiTags('placement')
@ApiBearerAuth()
@Controller('drives')
export class PlacementController {
  constructor(private readonly placementService: PlacementService) {}

  @Get()
  @ApiOperation({ summary: 'List CRC placement drives with real-time eligibility for Students' })
  async listDrives(
    @CurrentUser() viewer: AuthenticatedUser,
  ): Promise<{ data: DriveListItemDto[] }> {
    const data = await this.placementService.listDrives(viewer);
    return { data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get drive details, eligibility, JD PDF link, and linked prep summary' })
  async getDriveById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() viewer: AuthenticatedUser,
  ): Promise<{ data: DriveDetailDto }> {
    const data = await this.placementService.getDriveById(id, viewer);
    return { data };
  }

  @Post()
  @Roles('CRC', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Create a CRC placement drive in DRAFT status (FR-3.1)' })
  async createDrive(
    @Body(new ZodValidationPipe(CreateDriveDtoSchema)) body: CreateDriveDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ data: DriveDetailDto }> {
    const data = await this.placementService.createDrive(body, actor, req.ip ?? null);
    return { data };
  }

  @Patch(':id/status')
  @Roles('CRC', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Transition drive status (DRAFT -> OPEN -> CLOSED -> RESULTS_PUBLISHED)' })
  @ApiResponse({ status: 409, description: 'Invalid drive state machine transition' })
  async updateDriveStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateDriveStatusDtoSchema)) body: UpdateDriveStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ data: DriveDetailDto }> {
    const data = await this.placementService.updateDriveStatus(
      id,
      body.status,
      actor,
      req.ip ?? null,
    );
    return { data };
  }

  @Post(':id/apply')
  @Roles('STUDENT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apply to an OPEN CRC drive (re-validates eligibility server-side)' })
  @ApiResponse({ status: 403, description: 'Ineligible, non-STUDENT, or past deadline' })
  async applyToDrive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: DriveApplicationResponseDto }> {
    const data = await this.placementService.applyToDrive(id, actor);
    return { data };
  }
}
