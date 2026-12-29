// Let Vite fingerprint both files together. The module worker can import the
// same-origin core directly, without a CDN, blob scripts or a second download.
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';

export const ffmpegCore = { coreURL, wasmURL };

// Blob and File require an ArrayBuffer-backed view. Keep the exact byte range
// and avoid copying large recordings unless the buffer is shared.
export function mediaBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const { buffer, byteOffset, byteLength } = bytes;
  return buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer, byteOffset, byteLength)
    : bytes.slice();
}
