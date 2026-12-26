import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnsupportedMediaTypeException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  PresignMediaRequestDtoSchema,
  type PresignMediaRequestDto,
  type PresignMediaResponseDto,
} from '@gradagora/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { RateLimit, RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MediaService } from './media.service';

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('presign')
  @UseGuards(RedisRateLimitGuard)
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generate a 60s S3/MinIO presigned PUT URL (direct-to-storage upload, ADR-004)',
  })
  @ApiResponse({ status: 200, description: 'Presigned PUT URL and objectKey' })
  @ApiResponse({ status: 403, description: 'application/pdf restricted to CRC/SUPER_ADMIN' })
  @ApiResponse({ status: 415, description: 'multipart/form-data uploads are rejected' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (10 req/min)' })
  async presign(
    @Req() req: Request,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(PresignMediaRequestDtoSchema)) body: PresignMediaRequestDto,
  ): Promise<PresignMediaResponseDto> {
    const contentTypeHeader = (req.header('content-type') ?? '').toLowerCase();
    if (contentTypeHeader.includes('multipart/form-data')) {
      throw new UnsupportedMediaTypeException(
        'Direct multipart/form-data uploads are prohibited. Send JSON to request a presigned PUT URL.',
      );
    }
    return this.mediaService.createPresignedUploadUrl(body, actor.role);
  }
}
