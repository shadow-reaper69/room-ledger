import React, { useState, useEffect } from 'react';
import { MediaFile, MediaSource } from '../lib/types';
import { api } from '../lib/api';
import { Filter, X, Calendar, Download } from 'lucide-react';

interface MediaGalleryViewProps {
  roomId: string;
}

export const MediaGalleryView: React.FC<MediaGalleryViewProps> = ({ roomId }) => {
  const [mediaList, setMediaList] = useState<MediaFile[]>([]);
  const [filterSource, setFilterSource] = useState<MediaSource | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [activeMedia, setActiveMedia] = useState<MediaFile | null>(null);

  useEffect(() => {
    async function loadMedia() {
      setLoading(true);
      try {
        const sourceParam = filterSource === 'ALL' ? undefined : filterSource;
        const data = await api.listMedia(roomId, sourceParam);
        setMediaList(data);
      } catch (err) {
        console.error('Failed to load media:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMedia();
  }, [roomId, filterSource]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pb-8 max-w-2xl mx-auto w-full px-4 py-4">
      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 mb-5 p-1 bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg w-fit">
        <button
          onClick={() => setFilterSource('ALL')}
          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
            filterSource === 'ALL'
              ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
              : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
          }`}
        >
          All Photos
        </button>
        <button
          onClick={() => setFilterSource('RECEIPT')}
          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
            filterSource === 'RECEIPT'
              ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
              : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
          }`}
        >
          Receipts Only
        </button>
        <button
          onClick={() => setFilterSource('CHAT')}
          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
            filterSource === 'CHAT'
              ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
              : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
          }`}
        >
          Chat Photos
        </button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-[#8A8A92]">
          Loading media...
        </div>
      ) : mediaList.length === 0 ? (
        <div className="py-16 text-center text-xs text-[#8A8A92] border border-dashed border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg p-8">
          <p className="text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE] mb-1">
            No media found
          </p>
          <p className="max-w-xs mx-auto">
            Receipts attached to expenses or images shared in chat will appear in this quiet gallery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {mediaList.map((media) => (
            <div
              key={media.id}
              onClick={() => setActiveMedia(media)}
              className="group relative aspect-square rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E] cursor-pointer bg-[#F7F7F8] dark:bg-[#161618]"
            >
              <img
                src={media.thumbnail_url || media.url}
                alt={media.original_filename || 'media'}
                className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
              />
              <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between text-white text-[10px]">
                <span className="uppercase font-medium tracking-wider">
                  {media.source}
                </span>
                <span>
                  {new Date(media.created_at).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {activeMedia && (
        <div
          className="fixed inset-0 z-60 bg-black/85 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setActiveMedia(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeMedia.url}
              alt="media item"
              className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
            />
            <div className="mt-3 flex items-center justify-between w-full text-white/80 text-xs px-1">
              <span>
                {activeMedia.source === 'RECEIPT' ? 'Receipt Photo' : 'Chat Photo'} ·{' '}
                {new Date(activeMedia.created_at).toLocaleDateString([], {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <a
                href={activeMedia.url}
                download
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
            <button
              onClick={() => setActiveMedia(null)}
              className="absolute -top-10 right-0 p-1.5 text-white/70 hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
