'use server'

import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'

export async function saveUserGuideToPublic(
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
        intgr4_document_full_text: true,
      },
    })

    if (!userGuide?.intgr4_document_full_text) {
      return { success: false, error: 'Документ не найден' }
    }

    const document = userGuide.intgr4_document_full_text

    if (!document.fileBody || !document.fileName) {
      return { success: false, error: 'Файл не найден' }
    }

    return {
      success: true,
      url: `/api/version-documents/user-guide/${versionId}/${userGuideVersion}`,
      fileName: document.fileName,
    }
  } catch (error) {
    console.error('Error saving user guide:', error)
    return { success: false, error: 'Ошибка при открытии документа' }
  }
}
