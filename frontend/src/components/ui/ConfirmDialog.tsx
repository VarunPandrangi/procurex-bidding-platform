import React, { useRef, useState } from 'react'
import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Button } from './Button'
import './confirm-dialog.css'

export interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  message: string
  detail?: string
  confirmLabel?: string
  confirmVariant?: 'primary' | 'danger'
  onConfirm: () => Promise<void> | void
  onCancel: () => void
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  detail,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  onConfirm,
  onCancel,
}) => {
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState(false)
  const cancelButton = useRef<HTMLButtonElement>(null)

  const cancel = () => {
    setError(false)
    onCancel()
  }

  const handleConfirm = async () => {
    setError(false)
    setIsConfirming(true)
    try {
      await onConfirm()
    } catch {
      setError(true)
    } finally {
      setIsConfirming(false)
    }
  }

  return (
    <AlertDialog.Root open={isOpen} onOpenChange={(open) => { if (!open && !isConfirming) cancel() }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="confirm-backdrop" />
        <AlertDialog.Viewport className="confirm-viewport">
          <AlertDialog.Popup className="confirm-popup" initialFocus={cancelButton}>
            <AlertDialog.Title className="confirm-title">{title}</AlertDialog.Title>
            <AlertDialog.Description className="confirm-description">{message}</AlertDialog.Description>
            {detail && <p className="confirm-detail">{detail}</p>}
            {error && <p role="alert" className="mt-4 text-sm text-red">The change could not be saved. Try again.</p>}
            <div className="confirm-actions">
              <AlertDialog.Close render={<Button ref={cancelButton} variant="secondary" size="lg" disabled={isConfirming} />}>
                Cancel
              </AlertDialog.Close>
              <Button variant={confirmVariant} size="lg" onClick={handleConfirm} isLoading={isConfirming}>
                {confirmLabel}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
