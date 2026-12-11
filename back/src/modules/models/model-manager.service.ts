import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createWriteStream, mkdirSync, rmSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AnalysisGateway } from '../analysis/analysis.gateway.js';
import { MODEL_CATALOG, ModelCatalogEntry } from './model-catalog.js';

@Injectable()
export class ModelManagerService {
  private readonly logger = new Logger(ModelManagerService.name);
  private readonly modelsDir =
    process.env.MODELS_DIR ?? resolve(process.cwd(), '.models');
  private readonly downloads = new Map<string, AbortController>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AnalysisGateway,
  ) {
    mkdirSync(this.modelsDir, { recursive: true });
  }

  private async broadcastModels() {
    this.gateway.broadcastModels(await this.list());
  }

  async list() {
    const records = await this.prisma.model.findMany();
    return MODEL_CATALOG.map((entry) => {
      const record = records.find((item) => item.catalogId === entry.id);
      return {
        ...entry,
        status: record?.status ?? 'NOT_INSTALLED',
        downloadedBytes: record?.downloadedBytes ?? 0,
        sizeBytes: record?.sizeBytes ?? null,
        errorMessage: record?.errorMessage ?? null,
      };
    });
  }

  async download(catalogId: string) {
    const entry = MODEL_CATALOG.find((item) => item.id === catalogId);
    if (!entry) throw new NotFoundException('Model is not in the local catalog');

    if (this.downloads.has(catalogId)) return this.list();

    const targetDir = resolve(this.modelsDir, catalogId);
    mkdirSync(targetDir, { recursive: true });
    const controller = new AbortController();
    this.downloads.set(catalogId, controller);

    await this.prisma.model.upsert({
      where: { catalogId },
      create: {
        catalogId,
        name: entry.name,
        version: entry.version,
        format: entry.format,
        status: 'DOWNLOADING',
        diskPath: targetDir,
        downloadedBytes: 0,
      },
      update: {
        status: 'DOWNLOADING',
        diskPath: targetDir,
        downloadedBytes: 0,
        errorMessage: null,
      },
    });
    await this.broadcastModels();

    void this.downloadFiles(entry, targetDir, controller).catch(async (error: unknown) => {
      const message = error instanceof Error ? error.message : 'Download failed';
      await this.prisma.model.update({
        where: { catalogId },
        data: {
          status: controller.signal.aborted ? 'CANCELLED' : 'ERROR',
          errorMessage: controller.signal.aborted ? 'Download cancelled' : message,
        },
      });
      await this.broadcastModels();
      this.downloads.delete(catalogId);
    });

    return this.list();
  }

  async cancel(catalogId: string) {
    const controller = this.downloads.get(catalogId);
    if (!controller) throw new NotFoundException('No active download');
    controller.abort();
    await this.broadcastModels();
    return this.list();
  }

  async remove(catalogId: string) {
    const entry = MODEL_CATALOG.find((item) => item.id === catalogId);
    if (!entry) throw new NotFoundException('Model is not in the local catalog');
    const targetDir = resolve(this.modelsDir, catalogId);
    rmSync(targetDir, { recursive: true, force: true });
    await this.prisma.model.update({
      where: { catalogId },
      data: {
        status: 'NOT_INSTALLED',
        diskPath: null,
        downloadedBytes: 0,
        sizeBytes: null,
        errorMessage: null,
      },
    });
    await this.broadcastModels();
    return this.list();
  }

  async getInstalled(catalogId: string) {
    const entry = MODEL_CATALOG.find((item) => item.id === catalogId);
    if (!entry) throw new NotFoundException('Model is not in the local catalog');
    const record = await this.prisma.model.findUnique({ where: { catalogId } });
    if (!record || record.status !== 'INSTALLED' || !record.diskPath) {
      throw new NotFoundException('Model is not installed');
    }
    return { entry, record, diskPath: record.diskPath };
  }

  private async downloadFiles(
    entry: ModelCatalogEntry,
    targetDir: string,
    controller: AbortController,
  ): Promise<void> {
    let downloadedBytes = 0;
    for (const file of entry.files) {
      if (!file.required) continue;
      const destination = resolve(targetDir, file.relativePath);
      mkdirSync(resolve(destination, '..'), { recursive: true });
      const url = `https://huggingface.co/${entry.repository}/resolve/${entry.version}/${file.relativePath}?download=true`;
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok || !response.body) {
        throw new Error(`Failed to download ${file.relativePath}: HTTP ${response.status}`);
      }

      await pipeline(
        Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
        createWriteStream(destination),
      );

      const fileStat = await stat(destination);
      downloadedBytes += fileStat.size;
      await this.prisma.model.update({
        where: { catalogId: entry.id },
        data: { downloadedBytes },
      });
      await this.broadcastModels();
    }

    const record = await this.prisma.model.findUnique({ where: { catalogId: entry.id } });
    await this.prisma.model.update({
      where: { catalogId: entry.id },
      data: {
        status: 'INSTALLED',
        downloadedBytes,
        sizeBytes: downloadedBytes,
        errorMessage: null,
      },
    });
    await this.broadcastModels();
    this.downloads.delete(entry.id);
    this.logger.log(`Installed model ${entry.name} at ${record?.diskPath ?? targetDir}`);
  }
}
