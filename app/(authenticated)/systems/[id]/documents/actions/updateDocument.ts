'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { logDocumentChange } from '@/lib/changeLogHelpers'

export async function updateDocument(
  systemId: number,
  normativeDocumentId: number,
  lastChangeDate: string | null,
  formData: FormData
) {
  const session = await auth()
  if (!session?.user?.id) {
    return { success: false, error: 'Необходима авторизация' }
  }

  const userId = Number(session.user.id)
  const documentType = formData.get('documentType')
  const date = String(formData.get('normativeDocumentDate') ?? '')
  const normativeDocumentDate = date ? new Date(date) : null
  const docKind = String(formData.get('docKindId') ?? '')
  const docKindId = docKind ? Number(docKind) : null
  const normativeDocumentNumber = String(formData.get('normativeDocumentNumber') ?? '').trim()
  const approvedBy = String(formData.get('approvedBy') ?? '').trim()
  const documentBasicPoints = String(formData.get('documentBasicPoints') ?? '').trim()

  if (normativeDocumentDate && (
    Number.isNaN(normativeDocumentDate.getTime()) || normativeDocumentDate.toISOString().slice(0, 10) !== date
  )) {
    return { success: false, error: 'Дата документа указана неверно' }
  }
  if (docKindId !== null && !Number.isInteger(docKindId)) {
    return { success: false, error: 'Выберите тип документа из списка' }
  }
  if (normativeDocumentNumber.length > 100 || approvedBy.length > 200 || documentBasicPoints.length > 255) {
    return { success: false, error: 'Превышена допустимая длина реквизитов документа' }
  }
  try {
    const now = new Date()
    const result = await prisma.$transaction(async (tx) => {
      const where = { systemId_normativeDocumentId: { systemId, normativeDocumentId } }
      const doc = await tx.managingDocument.findUnique({
        where,
        select: {
          scanDocumentId: true,
          textDocumentId: true,
          lastChangeDate: true,
          normativeDocumentDate: true,
        },
      })

      if (!doc) {
        return { success: false, error: 'Документ не найден' } as const
      }
      if ((doc.lastChangeDate?.toISOString() ?? null) !== lastChangeDate) {
        return { success: false, error: 'Документ уже изменён. Обновите список и откройте его снова.' } as const
      }

      const documentId = doc.scanDocumentId ?? doc.textDocumentId
      const hasOneFile = (doc.scanDocumentId === null) !== (doc.textDocumentId === null)
      const fileLinks = hasOneFile && (documentType === 'scan' || documentType === 'text')
        ? {
            scanDocumentId: documentType === 'scan' ? documentId : null,
            textDocumentId: documentType === 'text' ? documentId : null,
          }
        : {}
      const dateChanged = date !== (doc.normativeDocumentDate?.toISOString().slice(0, 10) ?? '')
      await tx.managingDocument.update({
        where,
        data: {
          docKindId,
          normativeDocumentNumber: normativeDocumentNumber || null,
          ...(dateChanged && { normativeDocumentDate, onlyYearIsKnown: null }),
          approvedBy: approvedBy || null,
          documentBasicPoints: documentBasicPoints || null,
          ...fileLinks,
          lastChangeUser: userId,
          lastChangeDate: now,
        },
      })

      const storedFile = documentId === null ? null : await tx.documentFullText.findUnique({
        where: { documentId },
        select: { fileName: true },
      })
      return { success: true, documentId, fileName: storedFile?.fileName } as const
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (!result.success) return result

    await logDocumentChange(result.documentId ?? 0, 'updated', result.fileName || 'Документ', {
      systemId,
      normativeDocumentId,
    })
    revalidatePath(`/systems/${systemId}`)
    revalidatePath('/documents')
    return { success: true }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return { success: false, error: 'Возник конфликт сохранения. Повторите попытку.' }
    }
    console.error('Error updating document:', error)
    return { success: false, error: 'Ошибка при сохранении документа' }
  }
}
