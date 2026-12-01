import React, { useState } from 'react';
import { Category, MediaFile } from '../lib/types';
import { api } from '../lib/api';
import { X, Upload, Check, AlertCircle } from 'lucide-react';

interface AddEntryModalProps {
  roomId: string;
  categories: Category[];
  isOpen: boolean;
  defaultType?: 'EXPENSE' | 'INCOME';
  onClose: () => void;
  onEntryCreated: () => void;
}

export const AddEntryModal: React.FC<AddEntryModalProps> = ({
  roomId,
  categories,
  isOpen,
  defaultType = 'EXPENSE',
  onClose,
  onEntryCreated,
}) => {
  const [entryType, setEntryType] = useState<'EXPENSE' | 'INCOME'>(defaultType);

  React.useEffect(() => {
    if (isOpen) {
      setEntryType(defaultType);
    }
  }, [isOpen, defaultType]);
  const [amountRupees, setAmountRupees] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [receiptFiles, setReceiptFiles] = useState<MediaFile[]>([]);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setUploadingReceipt(true);
    setError(null);
    try {
      const media = await api.uploadMedia(roomId, file, 'RECEIPT');
      setReceiptFiles((prev) => [...prev, media]);
    } catch (err: any) {
      setError(err.message || 'Failed to upload receipt');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amt = parseFloat(amountRupees);
    if (isNaN(amt) || amt <= 0) {
      setError('Please enter a valid amount greater than ₹0');
      return;
    }

    if (!description.trim()) {
      setError('Please enter a description');
      return;
    }

    // Convert Rupees to whole integer Paise
    const amountPaise = Math.round(amt * 100);

    setSubmitting(true);
    try {
      await api.createEntry(roomId, {
        entry_type: entryType,
        amount_paise: amountPaise,
        description: description.trim(),
        entry_date: entryDate,
        category_id: categoryId || undefined,
        notes: notes.trim() || undefined,
        receipt_ids: receiptFiles.map((r) => r.id),
      });

      // Reset form
      setAmountRupees('');
      setDescription('');
      setNotes('');
      setReceiptFiles([]);
      onEntryCreated();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl w-full max-w-md overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E2E5] dark:border-[#2A2A2E]">
          <h2 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Add New Entry
          </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-md text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              <X className="w-4 h-4" />
            </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Type Toggle: Expense vs Income */}
          <div className="flex rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] p-1 bg-[#F7F7F8] dark:bg-[#161618]">
            <button
              type="button"
              onClick={() => setEntryType('EXPENSE')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                entryType === 'EXPENSE'
                  ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                  : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
              }`}
            >
              Expense (−)
            </button>
            <button
              type="button"
              onClick={() => setEntryType('INCOME')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                entryType === 'INCOME'
                  ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                  : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
              }`}
            >
              Income (+)
            </button>
          </div>

          {/* Amount in ₹ */}
          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Amount (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#8A8A92]">
                ₹
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                enterKeyHint="next"
                placeholder="0.00"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                autoFocus
                required
                className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg pl-8 pr-3 py-2 text-base font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Description
            </label>
            <input
              type="text"
              inputMode="text"
              enterKeyHint="next"
              placeholder="e.g. Groceries at Nature's Basket"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          {/* Category & Date Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#8A8A92] mb-1">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-2.5 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A8A92] mb-1">
                Date
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-2.5 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
              />
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Optional Note
            </label>
            <input
              type="text"
              inputMode="text"
              enterKeyHint="done"
              placeholder="Add details, who paid, splitting note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          {/* Receipt Upload */}
          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Receipt Photo (Optional)
            </label>

            {receiptFiles.length > 0 && (
              <div className="flex gap-2 mb-2 overflow-x-auto py-1">
                {receiptFiles.map((rf) => (
                  <div key={rf.id} className="relative group w-14 h-14 rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E]">
                    <img
                      src={rf.thumbnail_url || rf.url}
                      alt="receipt"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptFiles((prev) => prev.filter((x) => x.id !== rf.id))}
                      className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg cursor-pointer hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors">
              <Upload className="w-3.5 h-3.5 text-[#8A8A92]" />
              <span className="text-xs text-[#8A8A92]">
                {uploadingReceipt ? 'Uploading & stripping EXIF...' : 'Attach Receipt Photo'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={handleFileUpload}
                disabled={uploadingReceipt}
                className="hidden"
              />
            </label>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E2E5] dark:border-[#2A2A2E]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 text-xs font-medium bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {submitting ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
