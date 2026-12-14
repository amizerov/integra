import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'

const contentTypes: Record<string, string> = {
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  json: 'application/json',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  xsd: 'application/xml',
}

function getContentType(extension?: string | null) {
  return contentTypes[extension?.toLowerCase() || ''] || 'application/octet-stream'
}

function getContentDisposition(fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '\\"')
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ versionId: string; dataSchemaVersion: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { versionId: versionIdParam, dataSchemaVersion: dataSchemaVersionParam } = await params
  const versionId = Number(versionIdParam)
  const dataSchemaVersion = Number(dataSchemaVersionParam)
  if (!Number.isInteger(versionId) || !Number.isInteger(dataSchemaVersion)) {
    return new Response('Bad request', { status: 400 })
  }

  const schema = await prisma.schema.findUnique({
    where: {
      versionId_dataSchemaVersion: {
        versionId,
        dataSchemaVersion,
      },
    },
    include: { intgr4_document_full_text: true },
  })

  const document = schema?.intgr4_document_full_text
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
