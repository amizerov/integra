import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'

const contentTypes: Record<string, string> = {
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  json: 'application/json',
  pdf: 'application/pdf',
  png: 'image/png',
  rtf: 'application/rtf',
  txt: 'text/plain; charset=utf-8',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xml: 'application/xml',
}

function getContentType(extension?: string | null) {
  return contentTypes[extension?.toLowerCase() || ''] || 'application/octet-stream'
}

function getContentDisposition(fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '\\"')
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { documentId: documentIdParam } = await params
  const documentId = Number(documentIdParam)
  if (!Number.isInteger(documentId)) {
    return new Response('Bad request', { status: 400 })
  }

  const document = await prisma.documentFullText.findUnique({
    where: { documentId },
    select: {
      fileBody: true,
      fileExtension: true,
      fileName: true,
      fileSize: true,
    },
  })

  if (!document?.fileBody || !document.fileName) {
    return new Response('Not found', { status: 404 })
  }

  return new Response(new Uint8Array(document.fileBody), {
    headers: {
      'Content-Disposition': getContentDisposition(document.fileName),
      'Content-Length': String(document.fileSize || document.fileBody.length),
      'Content-Type': getContentType(document.fileExtension),
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
