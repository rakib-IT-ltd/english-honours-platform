import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { assertOwner, type AdminActor } from '../admin/actor.js';
import { PrismaService } from '../database/prisma.service.js';
import { IMAGE_ID, MAX_IMAGE_BYTES, sniffImageType } from './image-rules.js';

@Injectable()
export class StudyImagesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Owner only. Checks the real file type and size, then stores the bytes. */
  async upload(actor: AdminActor, body: unknown): Promise<{ id: string; path: string }> {
    assertOwner(actor, 'Adding pictures');
    if (!Buffer.isBuffer(body) || body.length === 0)
      throw new BadRequestException('Send the picture as the request body (JPEG, PNG or WebP).');
    if (body.length > MAX_IMAGE_BYTES)
      throw new PayloadTooLargeException('The picture is too large (limit 1.5 MB).');
    const mimeType = sniffImageType(body);
    if (!mimeType) throw new UnsupportedMediaTypeException('Only JPEG, PNG and WebP pictures.');
    const row = await this.prisma.studyImage.create({
      data: { mimeType, byteSize: body.length, data: new Uint8Array(body), uploadedById: actor.id },
      select: { id: true },
    });
    return { id: row.id, path: `/study-images/${row.id}` };
  }

  async read(id: string): Promise<{ mimeType: string; data: Buffer }> {
    if (!IMAGE_ID.test(id)) throw new NotFoundException('Picture not found');
    const row = await this.prisma.studyImage.findUnique({
      where: { id },
      select: { mimeType: true, data: true },
    });
    if (!row) throw new NotFoundException('Picture not found');
    return { mimeType: row.mimeType, data: Buffer.from(row.data) };
  }
}
