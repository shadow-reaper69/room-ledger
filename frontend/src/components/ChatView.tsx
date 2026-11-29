import React, { useState, useEffect, useRef } from 'react';
import { Message, User, Entry, MediaFile } from '../lib/types';
import { api } from '../lib/api';
import { formatPaiseToINR } from '../lib/formatters';
import {
  Send, Image as ImageIcon, Paperclip, X, CornerUpLeft,
  Check, CheckCheck, Tag, AlertCircle, Maximize2
} from 'lucide-react';

interface ChatViewProps {
  roomId: string;
  user: User;
  entries: Entry[];
}

export const ChatView: React.FC<ChatViewProps> = ({
  roomId,
  user,
  entries,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [attachedEntry, setAttachedEntry] = useState<Entry | null>(null);
  const [showEntryPicker, setShowEntryPicker] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [attachments, setAttachments] = useState<MediaFile[]>([]);
  const [sending, setSending] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Auto scroll to bottom
  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  // Fetch initial messages
  const loadMessages = async () => {
    try {
      const data = await api.listMessages(roomId);
      setMessages(data);
    } catch (err) {
      console.error('Failed to load messages:', err);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [roomId]);

  // Connect WebSocket with polling fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    let pingInterval: any = null;
    let pollInterval: any = null;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/rooms/${roomId}`;

    function connectWs() {
      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          // Connected! Clear any active fallback polling
          if (pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
          }
          // Start heartbeat ping every 25s
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send('ping');
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'NEW_MESSAGE' && data.message) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === data.message.id)) return prev;
                return [...prev, data.message];
              });
              scrollToBottom();
            }
          } catch {
            // Non-json ping/pong
          }
        };

        ws.onclose = () => {
          // On disconnect, activate 4-second HTTP polling fallback
          if (!pollInterval) {
            pollInterval = setInterval(loadMessages, 4000);
          }
        };

        ws.onerror = () => {
          if (!pollInterval) {
            pollInterval = setInterval(loadMessages, 4000);
          }
        };
      } catch {
        // Fallback to polling
        pollInterval = setInterval(loadMessages, 4000);
      }
    }

    connectWs();

    return () => {
      if (ws) ws.close();
      if (pingInterval) clearInterval(pingInterval);
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [roomId]);

  useEffect(() => {
    scrollToBottom(false);
  }, [messages.length]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    setUploadingFiles(true);
    try {
      for (const file of files) {
        const media = await api.uploadMedia(roomId, file, 'CHAT');
        setAttachments((prev) => [...prev, media]);
      }
    } catch (err: any) {
      alert(err.message || 'Image upload failed');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && attachments.length === 0 && !attachedEntry) return;

    setSending(true);
    try {
      const newMsg = await api.sendMessage(roomId, {
        message_text: inputText.trim() || undefined,
        reply_to_id: replyTo?.id,
        entry_ref_id: attachedEntry?.id,
        attachment_ids: attachments.map((a) => a.id),
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });

      setInputText('');
      setReplyTo(null);
      setAttachedEntry(null);
      setAttachments([]);
      scrollToBottom();
    } catch (err: any) {
      alert(err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-140px)] max-w-2xl mx-auto w-full">
      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#8A8A92] text-xs">
            <p className="text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE] mb-1">
              Private Conversation
            </p>
            <p className="max-w-xs">
              Talk directly about expenses, ask questions, or share receipts and photos.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMe = msg.sender_id === user.id;
            const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
              >
                {/* Sender label for received messages */}
                {!isMe && (
                  <span className="text-[11px] text-[#8A8A92] mb-1 px-1">
                    {msg.sender?.full_name || 'Friend'}
                  </span>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 space-y-1.5 shadow-2xs ${
                    isMe
                      ? 'bg-[#1F1F23] text-white rounded-br-xs'
                      : 'bg-[#EFEFF1] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] rounded-bl-xs'
                  }`}
                >
                  {/* Replied snippet if present */}
                  {msg.reply_to && (
                    <div
                      className={`text-xs p-2 rounded-lg mb-1.5 border-l-2 ${
                        isMe
                          ? 'bg-black/30 border-white/60 text-white/80'
                          : 'bg-black/5 dark:bg-white/5 border-[#1F1F23] dark:border-[#ECECEE] text-[#4A4A50] dark:text-[#A7A7AE]'
                      }`}
                    >
                      <div className="font-semibold text-[10px] uppercase">
                        {msg.reply_to.sender_name}
                      </div>
                      <div className="truncate text-xs">
                        {msg.reply_to.message_text || 'Photo attachment'}
                      </div>
                    </div>
                  )}

                  {/* Attached Entry Card if linked */}
                  {msg.entry_ref && (
                    <div
                      className={`p-2 rounded-lg text-xs flex items-center justify-between gap-3 mb-1.5 border ${
                        isMe
                          ? 'bg-white/10 border-white/20 text-white'
                          : 'bg-white dark:bg-[#1F1F23] border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#8A8A92]">
                          Re: Entry
                        </div>
                        <div className="font-medium truncate text-xs">
                          {msg.entry_ref.description}
                        </div>
                      </div>
                      <div className="font-semibold tabular-nums text-xs shrink-0">
                        {formatPaiseToINR(msg.entry_ref.amount_paise)}
                      </div>
                    </div>
                  )}

                  {/* Text Message */}
                  {msg.message_text && (
                    <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
                      {msg.message_text}
                    </p>
                  )}

                  {/* Attached Photos Grid */}
                  {msg.attachments.length > 0 && (
                    <div
                      className={`grid gap-1.5 mt-1 ${
                        msg.attachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {msg.attachments.map((att) => (
                        <div
                          key={att.id}
                          onClick={() => setLightboxImage(att.url)}
                          className="relative rounded-lg overflow-hidden cursor-pointer group/img max-h-56"
                        >
                          <img
                            src={att.thumbnail_url || att.url}
                            alt="Chat photo"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Maximize2 className="w-4 h-4" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Timestamp & status ticks */}
                  <div
                    className={`flex items-center justify-end gap-1 text-[10px] mt-0.5 ${
                      isMe ? 'text-white/60' : 'text-[#8A8A92]'
                    }`}
                  >
                    <span>{timeStr}</span>
                    {isMe && <CheckCheck className="w-3 h-3 text-white/80" />}
                  </div>
                </div>

                {/* Reply button on hover */}
                <button
                  onClick={() => setReplyTo(msg)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-[11px] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] flex items-center gap-1 mt-0.5 px-1"
                >
                  <CornerUpLeft className="w-3 h-3" />
                  Reply
                </button>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer Tray */}
      <div className="p-3 bg-white dark:bg-[#1F1F23] border-t border-[#E2E2E5] dark:border-[#2A2A2E]">
        {/* Reply Preview */}
        {replyTo && (
          <div className="flex items-center justify-between p-2 mb-2 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs">
            <div className="truncate">
              <span className="font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Replying to {replyTo.sender?.full_name || 'Friend'}:{' '}
              </span>
              <span className="text-[#8A8A92]">
                {replyTo.message_text || 'Photo attachment'}
              </span>
            </div>
            <button
              onClick={() => setReplyTo(null)}
              className="p-1 text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attached Entry Preview */}
        {attachedEntry && (
          <div className="flex items-center justify-between p-2 mb-2 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs">
            <div className="flex items-center gap-2 truncate">
              <Tag className="w-3.5 h-3.5 text-[#8A8A92]" />
              <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                Re: {attachedEntry.description}
              </span>
              <span className="tabular-nums font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                {formatPaiseToINR(attachedEntry.amount_paise)}
              </span>
            </div>
            <button
              onClick={() => setAttachedEntry(null)}
              className="p-1 text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Uploaded Attachments Preview */}
        {attachments.length > 0 && (
          <div className="flex gap-2 mb-2 overflow-x-auto py-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative group w-12 h-12 rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E]"
              >
                <img
                  src={att.thumbnail_url || att.url}
                  alt="upload preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Quick Entry Picker Dropdown */}
        {showEntryPicker && (
          <div className="mb-2 p-2 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] max-h-40 overflow-y-auto space-y-1 text-xs">
            <div className="text-[11px] font-medium text-[#8A8A92] px-1 mb-1">
              Select an entry to discuss:
            </div>
            {entries.slice(0, 10).map((ent) => (
              <div
                key={ent.id}
                onClick={() => {
                  setAttachedEntry(ent);
                  setShowEntryPicker(false);
                }}
                className="flex items-center justify-between p-1.5 rounded-md hover:bg-white dark:hover:bg-[#1F1F23] cursor-pointer transition-colors"
              >
                <span className="truncate text-[#1F1F23] dark:text-[#ECECEE]">
                  {ent.description}
                </span>
                <span className="font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE]">
                  {formatPaiseToINR(ent.amount_paise)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Composer Form */}
        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
          {/* Attach Entry Button */}
          <button
            type="button"
            onClick={() => setShowEntryPicker(!showEntryPicker)}
            title="Attach an entry card to this message"
            className={`p-2 rounded-lg border transition-colors ${
              attachedEntry || showEntryPicker
                ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] border-transparent'
                : 'border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            <Tag className="w-4 h-4" />
          </button>

          {/* Photo Upload Button */}
          <label
            title="Share photos"
            className="p-2 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] cursor-pointer transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic"
              onChange={handleFileUpload}
              disabled={uploadingFiles}
              className="hidden"
            />
          </label>

          {/* Input text */}
          <input
            type="text"
            placeholder={
              uploadingFiles
                ? 'Uploading photos...'
                : 'Message your friend...'
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            className="flex-1 bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
          />

          {/* Send Button */}
          <button
            type="submit"
            disabled={
              sending ||
              (!inputText.trim() && attachments.length === 0 && !attachedEntry)
            }
            className="p-2 rounded-lg bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Lightbox Image Viewer */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img
              src={lightboxImage}
              alt="full viewer"
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
