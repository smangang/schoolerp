/**
 * Scales a photo down in the browser before it is sent. Phone photos are 4-12 MB,
 * which is slow on school internet. Redrawing also removes the GPS position.
 * With maxBytes it gets smaller until it fits.
 */
export async function shrinkImage(file: File, maxSide: number, maxBytes = Infinity): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file // The server explains which types it accepts.
  }
  let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  let blob: Blob | null = null
  for (let tries = 0; tries < 8 && (!blob || blob.size > maxBytes); tries++, scale *= 0.8) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) break
  }
  bitmap.close()
  return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
}
