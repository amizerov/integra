'use server'

import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { logDocumentChange } from '@/lib/changeLogHelpers'

export async function deleteUserGuide(
  versionId: number,
  userGuideVersion: number,
  systemId: number
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Не авторизован' }
    }

    const userGuide = await prisma.userGuide.findUnique({
      where: {
        versionId_userGuideVersion: {
          versionId,
          userGuideVersion,
        },
      },
      include: {
        intgr4_document_full_text: {
          select: { documentId: true, fileName: true },
        },
      },
    })

    if (!userGuide) {
      return { success: false, error: 'Руководство не найдено' }
    }

    const fileName = userGuide.intgr4_document_full_text?.fileName
    const documentId = userGuide.fulltextDocumentId

    await prisma.userGuide.delete({
      where: {
        versionId_userGuideVersion: {
          versionId,
          userGuideVersion,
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
      `Руководство v${userGuideVersion}: ${userGuide.title || fileName || 'document'}`,
      { versionId, userGuideVersion, systemId }
    )

    return { success: true }
  } catch (error) {
    console.error('Error deleting user guide:', error)
    return { success: false, error: 'Ошибка при удалении документа' }
  }
}
