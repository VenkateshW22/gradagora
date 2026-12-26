import { randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_FILE_SIZE_BYTES,
  MAX_PDF_FILE_SIZE_BYTES,
  type AllowedMediaMimeType,
  type PresignMediaRequestDto,
  type PresignMediaResponseDto,
  type UserRole,
} from '@gradagora/contracts';

const MIME_TO_EXT: Record<AllowedMediaMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const PDF_ALLOWED_ROLES: ReadonlySet<UserRole> = new Set(['CRC', 'SUPER_ADMIN']);
const PRESIGN_UPLOAD_TTL_SECONDS = 60;
const PRESIGN_DOWNLOAD_TTL_SECONDS = 300;

@Injectable()
export class MediaService {
  private readonly s3Client: S3Client;
  private readonly bucket: string;

  constructor(private readonly configService: ConfigService) {
    const endpoint = this.configService.get<string>('S3_ENDPOINT') ?? 'http://localhost:9000';
    const region = this.configService.get<string>('S3_REGION') ?? 'us-east-1';
    const accessKeyId = this.configService.get<string>('S3_ACCESS_KEY') ?? 'minioadmin';
    const secretAccessKey =
      this.configService.get<string>('S3_SECRET_KEY') ?? 'minioadmin_dev_password';
    const forcePathStyle =
      (this.configService.get<string>('S3_FORCE_PATH_STYLE') ?? 'true').toLowerCase() !== 'false';

    this.bucket = this.configService.get<string>('S3_BUCKET') ?? 'gradagora-media';

    this.s3Client = new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  getBucketName(): string {
    return this.bucket;
  }

  async createPresignedUploadUrl(
    dto: PresignMediaRequestDto,
    actorRole: UserRole = 'STUDENT',
  ): Promise<PresignMediaResponseDto> {
    if (!ALLOWED_MEDIA_MIME_TYPES.includes(dto.contentType)) {
      throw new BadRequestException(
        `Unsupported media MIME type: ${dto.contentType}. Allowed: ${ALLOWED_MEDIA_MIME_TYPES.join(', ')}`,
      );
    }

    const isPdf = dto.contentType === 'application/pdf';
    if (isPdf && !PDF_ALLOWED_ROLES.has(actorRole)) {
      throw new ForbiddenException(
        'Only CRC and SUPER_ADMIN roles are permitted to upload JD PDF files',
      );
    }

    const maxBytes = isPdf ? MAX_PDF_FILE_SIZE_BYTES : MAX_MEDIA_FILE_SIZE_BYTES;
    if (dto.fileSizeBytes <= 0 || dto.fileSizeBytes > maxBytes) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${maxBytes} bytes`,
      );
    }

    const ext = MIME_TO_EXT[dto.contentType];
    const prefix = isPdf ? 'uploads/jds' : 'uploads/posts';
    const objectKey = `${prefix}/${randomUUID()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: dto.contentType,
      ContentLength: dto.fileSizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: PRESIGN_UPLOAD_TTL_SECONDS,
    });

    return {
      uploadUrl,
      objectKey,
      expiresInSeconds: PRESIGN_UPLOAD_TTL_SECONDS,
    };
  }

  async createPresignedDownloadUrl(objectKey: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });
    return getSignedUrl(this.s3Client, command, {
      expiresIn: PRESIGN_DOWNLOAD_TTL_SECONDS,
    });
  }

  async resolveMediaUrls(objectKeys: string[]): Promise<Record<string, string>> {
    const map: Record<string, string> = {};
    const uniqueKeys = [...new Set(objectKeys.filter((k) => k.trim().length > 0))];
    await Promise.all(
      uniqueKeys.map(async (key) => {
        map[key] = await this.createPresignedDownloadUrl(key);
      }),
    );
    return map;
  }
}
