/**
 * Drop-in for three's TextureLoader that decodes off the main thread.
 *
 * TextureLoader hands the GPU an <img>, which the browser decodes synchronously at upload time: a
 * 4K photo stalled a frame for 200-360 ms. Here the file is fetched and decoded by
 * createImageBitmap (a browser worker thread), already flipped (imageOrientation 'flipY', so the
 * texture keeps three's flipY = true convention), with no colour conversion (data maps stay
 * exact). The upload is then a plain copy; queueUpload() moves it ahead of first use.
 *
 * Falls back to TextureLoader where createImageBitmap with options is missing.
 */
import { Loader, Texture, TextureLoader } from 'three';

const BITMAP_OPTIONS: ImageBitmapOptions = {
  imageOrientation: 'flipY',
  premultiplyAlpha: 'none',
  colorSpaceConversion: 'none',
};

export class BitmapTextureLoader extends Loader<Texture> {
  override load(
    url: string,
    onLoad?: (texture: Texture) => void,
    _onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ): Texture {
    const texture = new Texture();
    const resolved = this.manager.resolveURL(this.path + url);
    this.manager.itemStart(resolved);
    const done = () => this.manager.itemEnd(resolved);
    if (typeof createImageBitmap === 'undefined') {
      return new TextureLoader(this.manager).load(url, onLoad, undefined, onError);
    }
    fetch(resolved, { credentials: this.withCredentials ? 'include' : 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${resolved}`);
        return res.blob();
      })
      .then((blob) => createImageBitmap(blob, BITMAP_OPTIONS))
      .then((bitmap) => {
        texture.image = bitmap;
        // Flipped at decode (see BITMAP_OPTIONS): WebGL ignores UNPACK_FLIP_Y for ImageBitmaps.
        texture.flipY = false;
        texture.needsUpdate = true;
        // Never bitmap.close() on dispose: textures from useLoader are cached by URL and reused
        // after a remount (always in dev's Strict Mode, and on scrolling back), and three
        // re-uploads a disposed texture from texture.image. A closed bitmap uploads as a 0 x 0
        // texture ("source data has been detached"): the city map went black that way. The
        // bitmap is freed with the texture by the garbage collector.
        onLoad?.(texture);
        done();
      })
      .catch((error: unknown) => {
        onError?.(error);
        this.manager.itemError(resolved);
        done();
      });
    return texture;
  }
}
