import React, { useState } from 'react';
import { Entry, RoomRole, EntryVersion, Category } from '../lib/types';
import { formatPaiseToINR, formatDateLabel } from '../lib/formatters';
import { api } from '../lib/api';
import {
  X, Calendar, Tag, User as UserIcon, History, Trash2, Edit2, AlertCircle,
  FileText, Check, HelpCircle, MessageCircle, Send
} from 'lucide-react';

interface EntryDetailModalProps {
  roomId: string;
  entry: Entry | null;
  categories: Category[];
  userRole: RoomRole;
  isOpen: boolean;
  onClose: () => void;
  onEntryUpdated: (updatedEntry?: Entry) => void;
}

export const EntryDetailModal: React.FC<EntryDetailModalProps> = ({
  roomId,
  entry,
  categories,
  userRole,
  isOpen,
  onClose,
  onEntryUpdated,
}) => {
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<EntryVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);

  // Question & Answer prompt state
  const [showQuestionInput, setShowQuestionInput] = useState(false);
  const [questionText, setQuestionText] = useState('');
  const [showAnswerInput, setShowAnswerInput] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Edit entry state (Manager only)
  const [isEditing, setIsEditing] = useState(false);
  const [editAmountRupees, setEditAmountRupees] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Soft delete state
  const [showDeletePrompt, setShowDeletePrompt] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lightbox for receipt
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  if (!isOpen || !entry) return null;

  const isManager = userRole === 'MANAGER';
  const isChecker = userRole === 'CHECKER';
  const isIncome = entry.entry_type === 'INCOME';

  const handleFetchVersions = async () => {
    if (showVersions) {
      setShowVersions(false);
      return;
    }
    setLoadingVersions(true);
    try {
      const data = await api.getEntryVersions(roomId, entry.id);
      setVersions(data);
      setShowVersions(true);
    } catch (err: any) {
      setError(err.message || 'Failed to load version history');
    } finally {
      setLoadingVersions(false);
    }
  };

  const startEditing = () => {
    setEditAmountRupees((entry.amount_paise / 100).toFixed(2));
    setEditDescription(entry.description);
    setEditCategoryId(entry.category_id || categories[0]?.id || '');
    setEditNotes(entry.notes || '');
    setIsEditing(true);
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amt = parseFloat(editAmountRupees);
    if (isNaN(amt) || amt <= 0) {
      setError('Please enter a valid amount greater than ₹0');
      return;
    }

    setSubmittingAction(true);
    try {
      const updated = await api.updateEntry(roomId, entry.id, {
        amount_paise: Math.round(amt * 100),
        description: editDescription.trim(),
        category_id: editCategoryId || undefined,
        notes: editNotes.trim() || undefined,
      });
      setIsEditing(false);
      onEntryUpdated(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to update entry');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAction = async (action: 'SEEN' | 'QUESTION' | 'ANSWER', comment?: string) => {
    setSubmittingAction(true);
    setError(null);
    try {
      const updated = await api.performEntryCheck(roomId, entry.id, {
        action,
        comment,
      });
      setShowQuestionInput(false);
      setQuestionText('');
      setShowAnswerInput(false);
      setAnswerText('');
      onEntryUpdated(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to submit check action');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteReason.trim()) {
      setError('Please provide a reason for deleting this entry');
      return;
    }

    setDeleting(true);
    setError(null);
    try {
      await api.deleteEntry(roomId, entry.id, deleteReason.trim());
      onEntryUpdated();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete entry');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl w-full max-w-lg overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E2E5] dark:border-[#2A2A2E] shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#8A8A92] uppercase tracking-wider">
                {entry.entry_type.toLowerCase()}
              </span>
              {entry.versions_count > 0 && (
                <button
                  onClick={handleFetchVersions}
                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] transition-colors"
                >
                  <History className="w-3 h-3" />
                  Edited ({entry.versions_count})
                </button>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-md text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5">
            {error && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {isEditing ? (
              /* Inline Edit Form for Manager */
              <form onSubmit={handleSaveEdit} className="space-y-3.5 p-3.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] bg-[#F7F7F8] dark:bg-[#161618]">
                <p className="text-xs font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                  Edit Entry (resets status to New)
                </p>
                <div>
                  <label className="block text-[11px] text-[#8A8A92] mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    value={editAmountRupees}
                    onChange={(e) => setEditAmountRupees(e.target.value)}
                    required
                    className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#8A8A92] mb-1">Description</label>
                  <input
                    type="text"
                    inputMode="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    required
                    className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#8A8A92] mb-1">Category</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#8A8A92] mb-1">Notes</label>
                  <input
                    type="text"
                    inputMode="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3 py-1 text-xs text-[#8A8A92]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="px-3.5 py-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] rounded-md text-xs font-medium"
                  >
                    {submittingAction ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              /* Amount & Description Display */
              <div>
                <div className="text-2xl sm:text-3xl font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE]">
                  {isIncome ? '+' : '−'}
                  {formatPaiseToINR(entry.amount_paise)}
                </div>
                <h3 className="text-base font-medium text-[#4A4A50] dark:text-[#C2C2C8] mt-1">
                  {entry.description}
                </h3>
              </div>
            )}

            {/* Metadata list */}
            <div className="bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#8A8A92]">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Date
                </span>
                <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                  {formatDateLabel(entry.entry_date)} ({entry.entry_date})
                </span>
              </div>

              {entry.category && (
                <div className="flex items-center justify-between text-[#8A8A92]">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    Category
                  </span>
                  <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                    {entry.category.name}
                  </span>
                </div>
              )}

              {entry.creator && (
                <div className="flex items-center justify-between text-[#8A8A92]">
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5" />
                    Recorded by
                  </span>
                  <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                    {entry.creator.full_name}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-[#8A8A92]">
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Status
                </span>
                <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                  {entry.status === 'NEW' && 'New (Not looked at yet)'}
                  {entry.status === 'SEEN' && 'Seen (Looked at)'}
                  {entry.status === 'QUESTION' && 'Question asked'}
                  {entry.status === 'ANSWERED' && 'Answered'}
                </span>
              </div>
            </div>

            {/* Notes if present */}
            {entry.notes && (
              <div>
                <h4 className="text-xs font-medium text-[#8A8A92] mb-1">Notes</h4>
                <p className="text-xs sm:text-sm text-[#4A4A50] dark:text-[#C2C2C8] p-3 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] whitespace-pre-wrap">
                  {entry.notes}
                </p>
              </div>
            )}

            {/* Receipts Gallery */}
            {entry.receipts.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-[#8A8A92] mb-2">Attached Receipt</h4>
                <div className="grid grid-cols-3 gap-2">
                  {entry.receipts.map((rec) => (
                    <div
                      key={rec.id}
                      onClick={() => setSelectedImage(rec.url)}
                      className="aspect-square rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E] cursor-pointer hover:opacity-90 transition-opacity"
                    >
                      <img
                        src={rec.thumbnail_url || rec.url}
                        alt="Receipt"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Discussion Thread for this entry */}
            <div className="border-t border-[#E2E2E5] dark:border-[#2A2A2E] pt-3 space-y-3">
              <h4 className="text-xs font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Discussion & Checks on this Entry
              </h4>

              {entry.checks.length > 0 ? (
                <div className="space-y-2">
                  {entry.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="p-2.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] bg-[#F7F7F8] dark:bg-[#161618] text-xs"
                    >
                      <div className="flex items-center justify-between text-[#8A8A92] mb-1">
                        <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                          {chk.user?.full_name || 'User'}
                        </span>
                        <span className="text-[11px] uppercase tracking-wider">
                          {chk.action}
                        </span>
                      </div>
                      {chk.comment && (
                        <p className="text-[#4A4A50] dark:text-[#C2C2C8] whitespace-pre-wrap">
                          "{chk.comment}"
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#8A8A92] italic">
                  No questions or comments yet.
                </p>
              )}

              {/* Message discussion input tagged to this entry */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!questionText.trim()) return;
                  setSubmittingAction(true);
                  try {
                    await api.postTimelineMessage(roomId, {
                      message_text: questionText.trim(),
                      ref_entry_id: entry.id,
                      idempotency_key: `sheet_msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                    });
                    setQuestionText('');
                    onEntryUpdated();
                  } catch (err: any) {
                    setError(err.message || 'Failed to post message');
                  } finally {
                    setSubmittingAction(false);
                  }
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  inputMode="text"
                  enterKeyHint="send"
                  placeholder="Discuss this entry..."
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={submittingAction || !questionText.trim()}
                  className="min-h-[44px] px-4 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] rounded-md text-xs font-medium hover:opacity-90 disabled:opacity-50"
                >
                  Post
                </button>
              </form>
            </div>

            {/* Version History Drawer inside modal */}
            {showVersions && (
              <div className="border-t border-[#E2E2E5] dark:border-[#2A2A2E] pt-4">
                <h4 className="text-xs font-semibold text-[#1F1F23] dark:text-[#ECECEE] mb-2">
                  Previous Versions (Non-silent edits)
                </h4>
                {loadingVersions ? (
                  <p className="text-xs text-[#8A8A92]">Loading history...</p>
                ) : versions.length === 0 ? (
                  <p className="text-xs text-[#8A8A92]">No previous versions found.</p>
                ) : (
                  <div className="space-y-2">
                    {versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="p-2.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] bg-[#F7F7F8] dark:bg-[#161618] text-xs space-y-1"
                      >
                        <div className="flex justify-between items-center text-[#8A8A92]">
                          <span>Version #{ver.version_number}</span>
                          <span className="tabular-nums font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                            {ver.entry_type === 'INCOME' ? '+' : '−'}
                            {formatPaiseToINR(ver.amount_paise)}
                          </span>
                        </div>
                        <div className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">
                          {ver.description}
                        </div>
                        {ver.notes && <div className="text-[#8A8A92]">{ver.notes}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Ask Question Input Box */}
            {showQuestionInput && (
              <div className="p-3 rounded-lg border border-[#1F1F23] dark:border-[#ECECEE] bg-[#F7F7F8] dark:bg-[#161618] space-y-2">
                <label className="block text-xs font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                  Ask a question about this entry
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Why was this ₹1,240? Did this include groceries?"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="w-full bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md p-2.5 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuestionInput(false)}
                    className="px-2.5 py-1 text-xs text-[#8A8A92]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submittingAction || !questionText.trim()}
                    onClick={() => handleAction('QUESTION', questionText.trim())}
                    className="px-3 py-1 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] rounded-md text-xs font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {submittingAction ? 'Sending...' : 'Ask Question'}
                  </button>
                </div>
              </div>
            )}

            {/* Answer Input Box */}
            {showAnswerInput && (
              <div className="p-3 rounded-lg border border-[#1F1F23] dark:border-[#ECECEE] bg-[#F7F7F8] dark:bg-[#161618] space-y-2">
                <label className="block text-xs font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                  Answer question
                </label>
                <textarea
                  rows={2}
                  placeholder="Provide clarity on the charge..."
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  className="w-full bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md p-2.5 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAnswerInput(false)}
                    className="px-2.5 py-1 text-xs text-[#8A8A92]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submittingAction || !answerText.trim()}
                    onClick={() => handleAction('ANSWER', answerText.trim())}
                    className="px-3 py-1 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] rounded-md text-xs font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {submittingAction ? 'Saving...' : 'Submit Answer'}
                  </button>
                </div>
              </div>
            )}

            {/* Soft Delete Form */}
            {showDeletePrompt && (
              <form onSubmit={handleDelete} className="p-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 space-y-2.5">
                <p className="text-xs text-[#1F1F23] dark:text-[#ECECEE] font-medium">
                  Provide a reason to delete (hide with history):
                </p>
                <input
                  type="text"
                  inputMode="text"
                  placeholder="e.g. Duplicate entry, incorrect receipt..."
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  required
                  className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeletePrompt(false)}
                    className="px-2.5 py-1 text-xs text-[#8A8A92]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleting}
                    className="px-3 py-1 bg-red-600 text-white rounded-md text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between px-5 py-3 border-t border-[#E2E2E5] dark:border-[#2A2A2E] bg-[#F7F7F8] dark:bg-[#161618] shrink-0">
            {/* Left side actions */}
            <div className="flex items-center gap-2">
              {isManager && (
                <>
                  {!isEditing && !showDeletePrompt && (
                    <button
                      onClick={startEditing}
                      className="inline-flex items-center gap-1 text-xs text-[#4A4A50] dark:text-[#C2C2C8] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  {!showDeletePrompt && (
                    <button
                      onClick={() => setShowDeletePrompt(true)}
                      className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </>
              )}

              {/* Manager answer prompt when question is open */}
              {isManager && entry.status === 'QUESTION' && !showAnswerInput && (
                <button
                  onClick={() => setShowAnswerInput(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1F1F23] dark:text-[#ECECEE] border border-[#1F1F23] dark:border-[#ECECEE] px-2.5 py-1 rounded-md"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Answer Question
                </button>
              )}
            </div>

            {/* Right side: Checker "Looks good" / "Ask a question" */}
            <div className="flex items-center gap-2">
              {isChecker && (
                <>
                  <button
                    onClick={() => setShowQuestionInput(true)}
                    disabled={submittingAction}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#4A4A50] dark:text-[#C2C2C8] hover:bg-white dark:hover:bg-[#1F1F23] transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Ask Question
                  </button>

                  <button
                    onClick={() => handleAction('SEEN')}
                    disabled={submittingAction}
                    className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] hover:opacity-90 transition-opacity"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Looks good
                  </button>
                </>
              )}

              <button
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#E2E2E5] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] rounded-lg hover:opacity-90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full screen receipt viewer lightbox */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img
              src={selectedImage}
              alt="Receipt full"
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
