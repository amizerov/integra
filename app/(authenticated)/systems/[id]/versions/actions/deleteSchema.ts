'use server'

import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { logDocumentChange } from '@/lib/changeLogHelpers'

export async function deleteSchema(versionId: number, dataSchemaVersion: number, systemId: number) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Не авторизован' }
    }

    const schema = await prisma.schema.findUnique({
      where: {
        versionId_dataSchemaVersion: {
          versionId,
          dataSchemaVersion,
        },
      },
      include: {
        intgr4_document_full_text: {
          select: { documentId: true, fileName: true },
        },
      },
    })

    if (!schema) {
      return { success: false, error: 'Схема не найдена' }
    }

    const fileName = schema.intgr4_document_full_text?.fileName
    const documentId = schema.dataSchemaDocumentId

    await prisma.schema.delete({
      where: {
        versionId_dataSchemaVersion: {
          versionId,
          dataSchemaVersion,
        },
      },
    })

    if (documentId) {
      await prisma.documentFullText.delete({
        where: { documentId },
      })
    }

    await logDocumentChange(
      documentId || 0,
      'deleted',
      `Схема БД v${dataSchemaVersion}: ${fileName || 'schema'}`,
      { versionId, systemId, dataSchemaVersion }
    )

    return { success: true }
  } catch (error) {
    console.error('Error deleting schema:', error)
    return { success: false, error: 'Ошибка при удалении схемы' }
  }
}
