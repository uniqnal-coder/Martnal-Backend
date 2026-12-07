import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { DomainError } from '../../core/domain/domain-error';
import { MAX_IMAGE_BYTES, type ImageStore, type StoredImage } from '../../core/domain/image-store';
import { detectImageMime } from '../../core/files/file-signature';

const MAX_SIDE = 1600;

/**
 * Pictures go to a public Supabase Storage bucket as WebP, at most 1600 px on the long side,
 * with metadata (EXIF, GPS) stripped. The type is read from the bytes, never from the name.
 */
export class SupabaseImageStore implements ImageStore {
  constructor(
    private readonly db: SupabaseClient | null,
    private readonly bucket: string,
  ) {}

  async save(folder: string, bytes: Buffer): Promise<StoredImage> {
    if (bytes.length === 0) throw DomainError.invalid('The file is empty');
    if (bytes.length > MAX_IMAGE_BYTES) throw DomainError.invalid('Pictures can be up to 8 MB');
    const mime = detectImageMime(bytes);
    if (!mime || mime === 'image/heic') {
      throw DomainError.invalid('Upload a JPEG, PNG or WebP picture');
    }
    if (!this.db) throw DomainError.unavailable('File storage is not configured');

    const webp = await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer()
      .catch(() => {
        throw DomainError.invalid('That picture could not be read');
      });

    const path = `${folder}/${randomUUID()}.webp`;
    const { error } = await this.db.storage
      .from(this.bucket)
      .upload(path, webp, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
    if (error) throw DomainError.unavailable('Could not store the picture, try again');
    const { data } = this.db.storage.from(this.bucket).getPublicUrl(path);
    return { url: data.publicUrl, path };
  }

  async remove(paths: string[]): Promise<void> {
    if (!this.db || paths.length === 0) return;
    // Best effort: a leftover file is harmless, a failed request should not fail the action.
    await this.db.storage.from(this.bucket).remove(paths);
  }
}
