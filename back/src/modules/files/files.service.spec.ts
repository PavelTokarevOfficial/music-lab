import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';
import { FilesService } from './files.service.js';

function createService() {
  const prisma = {
    storedFile: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  };
  const s3 = {
    config: { bucket: 'music-lab' },
    upload: vi.fn(),
    delete: vi.fn(),
  };
  const realtime = {
    publish: vi.fn(),
  };
  return {
    service: new FilesService(prisma as never, s3 as never, realtime as never),
    prisma,
    s3,
    realtime,
  };
}

describe('FilesService', () => {
  it('rejects unsupported MIME types without storing a file', async () => {
    const { service, prisma, s3 } = createService();
    const file = {
      mimetype: 'application/pdf',
      path: '/tmp/document.pdf',
      originalname: 'document.pdf',
      size: 10,
    } as Express.Multer.File;

    await expect(service.upload(file)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.storedFile.create).not.toHaveBeenCalled();
    expect(s3.upload).not.toHaveBeenCalled();
  });

  it('removes S3 and database objects before broadcasting the library', async () => {
    const { service, prisma, s3, realtime } = createService();
    const storedFile = {
      id: 'file-1',
      s3Key: 'audio/file-1.mp3',
    };
    prisma.storedFile.findUnique.mockResolvedValue(storedFile);
    prisma.storedFile.delete.mockResolvedValue(storedFile);
    prisma.storedFile.findMany.mockResolvedValue([]);

    await service.remove('file-1');

    expect(s3.delete).toHaveBeenCalledWith('audio/file-1.mp3');
    expect(prisma.storedFile.delete).toHaveBeenCalledWith({
      where: { id: 'file-1' },
    });
    expect(realtime.publish).toHaveBeenCalledWith('library-updated', []);
  });
});
