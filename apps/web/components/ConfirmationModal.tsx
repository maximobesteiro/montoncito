"use client";

import { Modal } from "./Modal";

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
  isPending?: boolean;
  error?: string | null;
}

export function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  isDestructive = false,
  isPending = false,
  error,
}: ConfirmationModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      title={title}
      onCancel={onCancel}
      onConfirm={onConfirm}
      confirmText={confirmText}
      cancelText={cancelText}
      busy={isPending}
    >
      <div className="space-y-4">
        <p className="text-text-muted font-medium break-words">{message}</p>
        {error && (
          <p role="alert" className="break-words">
            {error}
          </p>
        )}
        {isDestructive && (
          <p className="text-sm font-bold text-red-500 uppercase tracking-wider">
            Warning: This action cannot be undone.
          </p>
        )}
      </div>
    </Modal>
  );
}
