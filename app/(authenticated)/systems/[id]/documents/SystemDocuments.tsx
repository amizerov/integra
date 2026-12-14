'use client'

import { useState, useEffect, useCallback, useId, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { FiPlus, FiDownload, FiTrash2, FiFile, FiFileText, FiImage, FiCalendar, FiUser, FiEdit2 } from 'react-icons/fi'
import { getDocuments, uploadDocument, updateDocument, deleteDocument, getDocumentKinds } from './actions'
import toast from 'react-hot-toast'
import { useConfirm } from '@/components/ui/confirm-dialog'

interface Document {
  systemId: number
  normativeDocumentId: number
  normativeDocumentDate: Date | null
  normativeDocumentNumber: string | null
  approvedBy: string | null
  documentBasicPoints: string | null
  onlyYearIsKnown: number | null
  docKindId: number | null
  docKindName: string | null
  scanDocument: { documentId: number; fileName: string | null; fileExtension: string | null; fileSize: number | null } | null
  textDocument: { documentId: number; fileName: string | null; fileExtension: string | null; fileSize: number | null } | null
  createdBy: string | null
  creationDate: Date | null
  lastChangeDate: Date | null
}

interface DocumentKind {
  id: number
  name: string
}

interface SystemDocumentsProps {
  systemId: number
}

const emptyDocumentForm = {
  docKindId: '',
  normativeDocumentNumber: '',
  normativeDocumentDate: '',
  approvedBy: '',
  documentBasicPoints: '',
  documentType: 'text' as 'scan' | 'text',
}

export default function SystemDocuments({ systemId }: SystemDocumentsProps) {
  const router = useRouter()
  const confirm = useConfirm()
  const formId = useId()
  const dialogOpener = useRef<HTMLButtonElement | null>(null)
  const dialogTitle = useRef<HTMLHeadingElement>(null)
  const [documents, setDocuments] = useState<Document[]>([])
  const [documentKinds, setDocumentKinds] = useState<DocumentKind[]>([])
  const [loading, setLoading] = useState(true)
  const [showDocumentDialog, setShowDocumentDialog] = useState(false)
  const [editedDocument, setEditedDocument] = useState<Document | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [documentForm, setDocumentForm] = useState(emptyDocumentForm)

  const loadDocuments = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true)
    try {
      const result = await getDocuments(systemId)
      if (result.success && result.documents) {
        setDocuments(result.documents)
      }
    } catch (error) {
      console.error('Error loading documents:', error)
      toast.error('Ошибка при загрузке документов')
    } finally {
      setLoading(false)
    }
  }, [systemId])

  useEffect(() => {
    loadDocuments(true)
    loadDocumentKinds()
  }, [loadDocuments])

  const loadDocumentKinds = async () => {
    try {
      const result = await getDocumentKinds()
      if (result.success && result.kinds) {
        setDocumentKinds(result.kinds)
      }
    } catch (error) {
      console.error('Error loading document kinds:', error)
    }
  }

  const handleSave = async () => {
    if (!editedDocument && !selectedFile) {
      toast.error('Выберите файл')
      return
    }

    setIsSaving(true)
    try {
      const formData = new FormData()
      if (!editedDocument && selectedFile) formData.append('file', selectedFile)
      for (const [name, value] of Object.entries(documentForm)) {
        formData.append(name, value)
      }

      const result = editedDocument
        ? await updateDocument(
            systemId,
            editedDocument.normativeDocumentId,
            editedDocument.lastChangeDate ? new Date(editedDocument.lastChangeDate).toISOString() : null,
            formData
          )
        : await uploadDocument(systemId, formData)
      if (result.success) {
        toast.success(editedDocument ? 'Свойства документа сохранены' : 'Документ загружен')
        setShowDocumentDialog(false)
        loadDocuments()
        router.refresh()
      } else {
        toast.error(result.error || 'Ошибка при сохранении документа')
      }
    } catch (error) {
      console.error('Error saving document:', error)
      toast.error(editedDocument ? 'Ошибка при сохранении документа' : 'Ошибка при загрузке документа')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (doc: Document) => {
    const confirmed = await confirm({
      title: 'Удаление документа',
      message: 'Вы действительно хотите удалить этот документ? Это действие нельзя отменить.',
      confirmText: 'Удалить',
      cancelText: 'Отмена',
      variant: 'danger'
    })
    if (!confirmed) return

    try {
      const result = await deleteDocument(systemId, doc.normativeDocumentId)
      if (result.success) {
        toast.success('Документ удалён')
        loadDocuments()
        router.refresh()
      } else {
        toast.error(result.error || 'Ошибка при удалении')
      }
    } catch (error) {
      console.error('Error deleting:', error)
      toast.error('Ошибка при удалении документа')
    }
  }

  const handleDownload = (documentId: number) => {
    const a = document.createElement('a')
    a.href = `/api/documents/${documentId}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const openDocumentDialog = (opener: HTMLButtonElement, doc: Document | null = null) => {
    dialogOpener.current = opener
    setEditedDocument(doc)
    setSelectedFile(null)
    setDocumentForm(doc ? {
      docKindId: doc.docKindId?.toString() ?? '',
      normativeDocumentNumber: doc.normativeDocumentNumber ?? '',
      normativeDocumentDate: doc.normativeDocumentDate
        ? new Date(doc.normativeDocumentDate).toISOString().slice(0, 10)
        : '',
      approvedBy: doc.approvedBy ?? '',
      documentBasicPoints: doc.documentBasicPoints ?? '',
      documentType: doc.scanDocument ? 'scan' : 'text',
    } : emptyDocumentForm)
    setShowDocumentDialog(true)
  }

  const formatDate = (date: Date | null) => {
    if (!date) return '—'
    return new Date(date).toLocaleDateString('ru-RU')
  }

  const formatFileSize = (bytes: number | null | undefined) => {
    if (!bytes) return '—'
    if (bytes < 1024) return `${bytes} Б`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
  }

  const getFileIcon = (extension: string | null | undefined) => {
    if (!extension) return <FiFile className="h-5 w-5" />
    const ext = extension.toLowerCase()
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'tiff', 'pdf'].includes(ext)) {
      return <FiImage className="h-5 w-5" />
    }
    if (['doc', 'docx', 'txt', 'rtf', 'odt'].includes(ext)) {
      return <FiFileText className="h-5 w-5" />
    }
    return <FiFile className="h-5 w-5" />
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-12">
          <div className="flex justify-center">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Документы системы</CardTitle>
            <Button size="sm" onClick={(event) => openDocumentDialog(event.currentTarget)}>
              <FiPlus className="h-4 w-4 mr-2" />
              Добавить документ
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FiFile className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Документов пока нет</p>
              <Button 
                size="sm" 
                variant="outline" 
                className="mt-4"
                onClick={(event) => openDocumentDialog(event.currentTarget)}
              >
                <FiPlus className="h-4 w-4 mr-2" />
                Добавить первый документ
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <div 
                  key={`${doc.systemId}-${doc.normativeDocumentId}`}
                  className="flex items-start justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      {getFileIcon(doc.scanDocument?.fileExtension || doc.textDocument?.fileExtension)}
                      <span className="font-medium">
                        {doc.scanDocument?.fileName || doc.textDocument?.fileName || 'Без названия'}
                      </span>
                      {doc.docKindName && (
                        <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded">
                          {doc.docKindName}
                        </span>
                      )}
                    </div>
                    
                    {doc.documentBasicPoints && (
                      <p className="text-sm text-muted-foreground mb-2">
                        {doc.documentBasicPoints}
                      </p>
                    )}

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      {doc.normativeDocumentNumber && (
                        <span>№ {doc.normativeDocumentNumber}</span>
                      )}
                      {doc.normativeDocumentDate && (
                        <span className="flex items-center gap-1">
                          <FiCalendar className="h-3 w-3" />
                          {formatDate(doc.normativeDocumentDate)}
                        </span>
                      )}
                      {doc.createdBy && (
                        <span className="flex items-center gap-1">
                          <FiUser className="h-3 w-3" />
                          {doc.createdBy}
                        </span>
                      )}
                      <span>
                        {formatFileSize(doc.scanDocument?.fileSize || doc.textDocument?.fileSize)}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2 ml-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(event) => openDocumentDialog(event.currentTarget, doc)}
                      title="Редактировать свойства документа"
                      aria-label={`Редактировать свойства документа: ${doc.scanDocument?.fileName || doc.textDocument?.fileName || 'Без названия'}`}
                    >
                      <FiEdit2 className="h-4 w-4" />
                    </Button>
                    {(doc.scanDocument || doc.textDocument) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDownload(
                          doc.scanDocument?.documentId || doc.textDocument?.documentId || 0
                        )}
                        title="Скачать"
                      >
                        <FiDownload className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDelete(doc)}
                      title="Удалить"
                    >
                      <FiTrash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={showDocumentDialog}
        onOpenChange={(open) => {
          if (!open && !isSaving) setShowDocumentDialog(false)
        }}
      >
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[500px]"
          onOpenAutoFocus={(event) => {
            if (editedDocument && dialogTitle.current) {
              event.preventDefault()
              dialogTitle.current.focus({ preventScroll: true })
            }
          }}
          onCloseAutoFocus={(event) => {
            if (dialogOpener.current?.isConnected) {
              event.preventDefault()
              dialogOpener.current.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle ref={dialogTitle} tabIndex={-1} className="focus:outline-none">
              {editedDocument ? 'Редактировать свойства документа' : 'Добавить документ'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {editedDocument ? 'Измените реквизиты документа.' : 'Выберите файл и заполните реквизиты документа.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!isSaving) void handleSave()
            }}
          >
            <fieldset disabled={isSaving} className="space-y-4 py-4">
              {editedDocument ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Файл</p>
                  <p className="break-all text-sm text-muted-foreground">
                    {[editedDocument.textDocument?.fileName, editedDocument.scanDocument?.fileName].filter(Boolean).join(', ') || 'Файл не прикреплён'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor={`${formId}-file`}>Файл *</Label>
                  <Input
                    id={`${formId}-file`}
                    type="file"
                    required
                    onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.rtf,.jpg,.jpeg,.png,.gif"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor={`${formId}-kind`}>Тип документа</Label>
                <select
                  id={`${formId}-kind`}
                  value={documentForm.docKindId}
                  onChange={(e) => setDocumentForm({ ...documentForm, docKindId: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Не указан</option>
                  {editedDocument?.docKindId != null && !documentKinds.some(kind => kind.id === editedDocument.docKindId) && (
                    <option value={editedDocument.docKindId}>{editedDocument.docKindName || editedDocument.docKindId}</option>
                  )}
                  {documentKinds.map(kind => (
                    <option key={kind.id} value={kind.id}>{kind.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor={`${formId}-number`}>Номер документа</Label>
                  <Input
                    id={`${formId}-number`}
                    value={documentForm.normativeDocumentNumber}
                    onChange={(e) => setDocumentForm({ ...documentForm, normativeDocumentNumber: e.target.value })}
                    maxLength={100}
                    placeholder="№ документа"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${formId}-date`}>Дата документа</Label>
                  <Input
                    id={`${formId}-date`}
                    type="date"
                    value={documentForm.normativeDocumentDate}
                    onChange={(e) => setDocumentForm({ ...documentForm, normativeDocumentDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor={`${formId}-approved`}>Утверждён</Label>
                <Input
                  id={`${formId}-approved`}
                  value={documentForm.approvedBy}
                  onChange={(e) => setDocumentForm({ ...documentForm, approvedBy: e.target.value })}
                  maxLength={200}
                  placeholder="Кем утверждён документ"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`${formId}-summary`}>Основные положения</Label>
                <textarea
                  id={`${formId}-summary`}
                  value={documentForm.documentBasicPoints}
                  onChange={(e) => setDocumentForm({ ...documentForm, documentBasicPoints: e.target.value })}
                  maxLength={255}
                  placeholder="Краткое описание содержания"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                  rows={3}
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Тип файла</legend>
                {editedDocument && Boolean(editedDocument.scanDocument) === Boolean(editedDocument.textDocument) ? (
                  <p className="text-sm text-muted-foreground">
                    {editedDocument.scanDocument ? 'Текстовый документ и скан-копия' : 'Файл не прикреплён'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-4">
                    {([
                      ['text', 'Текстовый документ'],
                      ['scan', 'Скан-копия'],
                    ] as const).map(([type, label]) => (
                      <label key={type} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="documentType"
                          value={type}
                          checked={documentForm.documentType === type}
                          onChange={() => setDocumentForm({ ...documentForm, documentType: type })}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            </fieldset>

            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSaving} onClick={() => setShowDocumentDialog(false)}>
                Отмена
              </Button>
              <Button type="submit" disabled={isSaving || (!editedDocument && !selectedFile)}>
                {isSaving ? 'Сохранение…' : editedDocument ? 'Сохранить' : 'Загрузить'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
