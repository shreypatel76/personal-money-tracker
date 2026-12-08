import React from 'react';
import { Modal } from '../Modal';
import { Trash2 } from 'lucide-react';
import { IsoIcon } from '../../ui';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  itemName?: string;
  itemDetails?: string;
  isPermanent?: boolean;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Delete Record',
  itemName,
  itemDetails,
  isPermanent = false,
}) => {
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleConfirm = async () => {
    try {
      setIsDeleting(true);
      await onConfirm();
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={isPermanent ? 'Permanent deletion cannot be undone' : 'Move record to Recycle Bin'}
      maxWidth="sm"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/40 text-rose-800 dark:text-rose-300">
          <IsoIcon icon={Trash2} theme="iso-red" size="md" variant="filled" className="mt-0.5" />
          <div>
            <p className="font-semibold text-sm text-rose-900 dark:text-rose-200">
              Are you sure you want to delete this?
            </p>
            {itemName && (
              <p className="font-bold text-slate-800 dark:text-white mt-1">
                &ldquo;{itemName}&rdquo;
              </p>
            )}
            {itemDetails && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {itemDetails}
              </p>
            )}
            <p className="text-[11px] text-rose-700 dark:text-rose-300/80 mt-2">
              {isPermanent
                ? 'This record will be permanently erased from your offline database.'
                : 'This record will be moved to the Recycle Bin. Wallet balances will be reconciled, and you can restore it anytime.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#141720] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-md shadow-rose-500/20 transition-all disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isDeleting ? 'Deleting...' : isPermanent ? 'Erase Permanently' : 'Delete Record'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
