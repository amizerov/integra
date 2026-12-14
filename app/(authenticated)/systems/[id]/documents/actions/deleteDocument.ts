'use server'

import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { logDocumentChange } from '@/lib/changeLogHelpers'

export async function deleteDocument(
  systemId: number,
  normativeDocumentId: number
) {
  const session = await auth()

  if (!session?.user?.id) {
    return { success: false, error: 'Необходима авторизация' }
  }

  try {
    // Get the document to find linked files
    const doc = await prisma.managingDocument.findUnique({
      where: {
        systemId_normativeDocumentId: {
          systemId,
          normativeDocumentId
        }
      },
      include: {
        intgr4_document_full_text_intgr3_managing_documents_scan_document_idTointgr4_document_full_text: true,
        intgr4_document_full_text_intgr3_managing_documents_text_document_idTointgr4_document_full_text: true,
      }
    })

    if (!doc) {
      return { success: false, error: 'Документ не найден' }
    }

    // Get file names for deletion from public folder
    const scanDoc = doc.intgr4_document_full_text_intgr3_managing_documents_scan_document_idTointgr4_document_full_text
    const textDoc = doc.intgr4_document_full_text_intgr3_managing_documents_text_document_idTointgr4_document_full_text

    const documentName = scanDoc?.fileName || textDoc?.fileName || 'Документ'

    // Delete managing document record
    await prisma.managingDocument.delete({
      where: {
        systemId_normativeDocumentId: {
          systemId,
          normativeDocumentId
        }
      }
    })

    // Delete document full text records
    if (doc.scanDocumentId) {
      await prisma.documentFullText.delete({
        where: { documentId: doc.scanDocumentId }
      }).catch(() => {})
    }

    if (doc.textDocumentId) {
      await prisma.documentFullText.delete({
        where: { documentId: doc.textDocumentId }
      }).catch(() => {})
    }

    // Логируем удаление документа
    await logDocumentChange(
      doc.scanDocumentId || doc.textDocumentId || 0,
      'deleted',
      documentName,
      { systemId, normativeDocumentId }
    )

    revalidatePath(`/systems/${systemId}`)

    return { success: true }
  } catch (error) {
    console.error('Error deleting document:', error)
    return { success: false, error: 'Ошибка при удалении документа' }
  }
}
