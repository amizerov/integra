'use server'

import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { logDocumentChange } from '@/lib/changeLogHelpers'

export async function uploadUserGuide(
  versionId: number,
  formData: FormData
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Не авторизован' }
    }

    const file = formData.get('file') as File
    if (!file) {
      return { success: false, error: 'Файл не выбран' }
    }

    const title = formData.get('title') as string
    const yearPublished = formData.get('yearPublished') as string
    const authorsList = formData.get('authorsList') as string
    const publisher = formData.get('publisher') as string
    const systemId = formData.get('systemId') as string

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const fileExtension = file.name.split('.').pop() || ''

    const maxDoc = await prisma.documentFullText.findFirst({
      orderBy: { documentId: 'desc' },
      select: { documentId: true },
    })
    const newDocId = (maxDoc?.documentId || 0) + 1

    const document = await prisma.documentFullText.create({
      data: {
        documentId: newDocId,
        fileName: file.name,
        fileExtension,
        fileBody: buffer,
        fileSize: file.size,
        userId: Number(session.user.id),
        creationDate: new Date(),
        lastChangeUser: Number(session.user.id),
        lastChangeDate: new Date(),
      },
    })

    const maxGuide = await prisma.userGuide.findFirst({
      where: { versionId },
      orderBy: { userGuideVersion: 'desc' },
      select: { userGuideVersion: true },
    })
    const userGuideVersion = (maxGuide?.userGuideVersion || 0) + 1
    const truncatedTitle = (title || file.name).substring(0, 20)

    const userGuide = await prisma.userGuide.create({
      data: {
        versionId,
        userGuideVersion,
        title: truncatedTitle,
        yearPublished: yearPublished ? parseInt(yearPublished) : null,
        authorsList: authorsList || null,
        publisher: publisher || null,
        fulltextDocumentId: document.documentId,
        userId: Number(session.user.id),
        creationDate: new Date(),
        lastChangeUser: Number(session.user.id),
        lastChangeDate: new Date(),
      },
    })

    await logDocumentChange(
      document.documentId,
      'created',
      `Руководство v${userGuideVersion}: ${truncatedTitle}`,
      { versionId, userGuideVersion, systemId, title: truncatedTitle }
    )

    return { success: true, data: userGuide }
  } catch (error) {
    console.error('Error uploading user guide:', error)
    return { success: false, error: 'Ошибка при загрузке документа' }
  }
}
