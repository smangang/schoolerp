import { assetUrl } from '@/lib/cms'

/** A photo from the school-assets bucket. Already scaled down when it was uploaded. */
export function Photo({ path, alt, className, eager }: { path: string; alt: string; className?: string; eager?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={assetUrl(path)} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" className={className} />
}
