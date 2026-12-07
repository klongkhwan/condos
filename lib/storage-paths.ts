export const DOCUMENTS_BUCKET = "documents"

// documents.file_url keeps the public-URL form written at upload time; the bucket is
// private, so the URL itself no longer opens. Pages turn it into a signed URL.
const URL_MARKERS = [
  `/object/public/${DOCUMENTS_BUCKET}/`,
  `/object/sign/${DOCUMENTS_BUCKET}/`,
  `/object/authenticated/${DOCUMENTS_BUCKET}/`,
]

/** Storage object path ("condos/<id>/<type>/<file>") for a stored file URL or bare path. */
export function documentStoragePath(fileUrl: string | null | undefined): string | null {
  if (!fileUrl) return null
  for (const marker of URL_MARKERS) {
    const i = fileUrl.indexOf(marker)
    if (i >= 0) return decodeURIComponent(fileUrl.substring(i + marker.length).split("?")[0]) || null
  }
  return /^[a-z-]+\//.test(fileUrl) && !fileUrl.includes("://") ? fileUrl : null
}
