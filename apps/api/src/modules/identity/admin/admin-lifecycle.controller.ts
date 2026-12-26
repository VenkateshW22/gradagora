import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ArchiveBatchRequestSchema,
  StudentImportRequestSchema,
  type ArchiveBatchRequest,
  type ArchiveBatchResponse,
  type StudentImportRequest,
  type StudentImportSummary,
} from '@gradagora/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { AdminLifecycleService } from './admin-lifecycle.service';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminLifecycleController {
  constructor(private readonly adminLifecycleService: AdminLifecycleService) {}

  @Post('students/import')
  @Roles('CRC', 'SUPER_ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk CSV import to upsert student profiles (CRC / SUPER_ADMIN)' })
  @ApiResponse({ status: 200, description: 'Row-level import summary' })
  @ApiResponse({ status: 403, description: 'Forbidden for non-CRC/SUPER_ADMIN roles' })
  async importStudents(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(StudentImportRequestSchema)) body: StudentImportRequest,
    @Req() req: Request,
  ): Promise<StudentImportSummary> {
    return this.adminLifecycleService.importStudents(actor, body.csvContent, req.ip ?? null);
  }

  @Post('batches/archive')
  @Roles('SUPER_ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transition a graduating batch from STUDENT to ALUMNI (SUPER_ADMIN)' })
  @ApiResponse({ status: 200, description: 'Batch archival summary' })
  @ApiResponse({ status: 403, description: 'Forbidden for non-SUPER_ADMIN roles' })
  async archiveBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(ArchiveBatchRequestSchema)) body: ArchiveBatchRequest,
    @Req() req: Request,
  ): Promise<ArchiveBatchResponse> {
    return this.adminLifecycleService.archiveBatch(actor, body.batchYear, req.ip ?? null);
  }
}
