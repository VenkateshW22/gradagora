import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaService } from './media.service';

// Minimal 1x1 transparent PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('MediaService (MinIO integration)', () => {
  const endpoint = process.env.S3_ENDPOINT ?? 'http://localhost:9000';
  const bucket = process.env.S3_BUCKET ?? 'gradagora-media';
  const accessKeyId = process.env.S3_ACCESS_KEY ?? 'minioadmin';
  const secretAccessKey = process.env.S3_SECRET_KEY ?? 'minioadmin_dev_password';

  const config = new ConfigService({
    S3_ENDPOINT: endpoint,
    S3_BUCKET: bucket,
    S3_ACCESS_KEY: accessKeyId,
    S3_SECRET_KEY: secretAccessKey,
    S3_REGION: 'us-east-1',
    S3_FORCE_PATH_STYLE: 'true',
  });
  const mediaService = new MediaService(config);
  const s3 = new S3Client({
    region: 'us-east-1',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });

  let uploadedKey: string | undefined;

  afterAll(async () => {
    if (uploadedKey) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: uploadedKey })).catch(() => undefined);
    }
  });

  it('generates presigned PUT & GET URLs and uploads a PNG directly to MinIO', async () => {
    const presign = await mediaService.createPresignedUploadUrl({
      contentType: 'image/png',
      fileSizeBytes: TINY_PNG.length,
      fileName: 'diagram.png',
    });
    uploadedKey = presign.objectKey;

    expect(presign.objectKey).toMatch(/^uploads\/posts\/.+\.png$/);
    expect(presign.expiresInSeconds).toBe(60);

    const putRes = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: TINY_PNG,
    });
    expect(putRes.ok).toBe(true);

    const getUrl = await mediaService.createPresignedDownloadUrl(presign.objectKey);
    const getRes = await fetch(getUrl);
    expect(getRes.ok).toBe(true);
    const fetchedBuf = Buffer.from(await getRes.arrayBuffer());
    expect(fetchedBuf.equals(TINY_PNG)).toBe(true);
  });

  it('rejects oversized files (> 5MB)', async () => {
    await expect(
      mediaService.createPresignedUploadUrl({
        contentType: 'image/png',
        fileSizeBytes: 6 * 1024 * 1024,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
