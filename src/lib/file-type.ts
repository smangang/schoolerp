export interface FileType {
  ext: 'jpg' | 'png' | 'webp' | 'pdf'
  mime: string
}

/** Reads the type from the file's first bytes. The name and type a browser sends can be anything. */
export function detectFileType(bytes: Uint8Array): FileType | null {
  const starts = (offset: number, ...expected: number[]) => expected.every((byte, i) => bytes[offset + i] === byte)
  if (starts(0, 0xff, 0xd8, 0xff)) return { ext: 'jpg', mime: 'image/jpeg' }
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: 'png', mime: 'image/png' }
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { ext: 'webp', mime: 'image/webp' }
  if (starts(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: 'pdf', mime: 'application/pdf' }
  return null
}

/** Content types the portal will send back for a stored file. */
export const mimeForPath = (path: string) =>
  ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' })[path.split('.').pop() ?? '']
