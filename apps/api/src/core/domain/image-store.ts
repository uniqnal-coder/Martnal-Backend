/** A stored picture: its public URL and its path in storage (to delete it later). */
export interface StoredImage {
  url: string;
  path: string;
}

/** Saves catalog pictures (products, categories, banners). */
export interface ImageStore {
  /** Checks the bytes are a real image, normalises it and stores it under `folder/`. */
  save(folder: string, bytes: Buffer): Promise<StoredImage>;
  remove(paths: string[]): Promise<void>;
}
export const IMAGE_STORE = Symbol('IMAGE_STORE');

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
