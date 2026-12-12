import { useEffect, useRef, useState } from 'react';
import { Film, Link2, Loader2, Search, SendHorizontal, Upload, X } from 'lucide-react';
import apiClient, { getErrorMessage } from '../api/client';

const QUICK_CATEGORIES = [
  { label: 'Trending', query: '' },
  { label: 'Happy', query: 'happy' },
  { label: 'Laugh', query: 'laugh' },
  { label: 'Love', query: 'love' },
  { label: 'Hi / Wave', query: 'wave' },
  { label: 'Thumbs Up', query: 'thumbsup' },
  { label: 'Dance', query: 'dance' },
  { label: 'Celebrate', query: 'celebrate' },
  { label: 'Hug', query: 'hug' },
  { label: 'Cool', query: 'cool' },
  { label: 'Sorry', query: 'sorry' },
  { label: 'Cry', query: 'cry' },
];

export default function GifPicker({ open, onClose, onSendGif, sending }) {
  const [tab, setTab] = useState('browse'); // 'browse' | 'custom'
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('Trending');
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [customUrl, setCustomUrl] = useState('');
  const [customPreview, setCustomPreview] = useState('');
  const [customError, setCustomError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!open || tab !== 'browse') return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiClient.get('/gifs', {
          params: query.trim() ? { q: query.trim() } : {},
        });
        if (active) {
          setGifs(res.data.gifs || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, 'Failed to load GIFs.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, tab, query]);

  if (!open) return null;

  const handleCategoryClick = (cat) => {
    setActiveCat(cat.label);
    setQuery(cat.query);
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setCustomError('');
    if (!file) return;

    if (!file.type || (file.type !== 'image/gif' && file.type !== 'image/webp')) {
      setCustomError('Please choose a .gif or animated .webp file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setCustomError('GIF file must be smaller than 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setCustomError('Failed to read GIF file.');
    reader.onload = () => {
      setCustomPreview(reader.result);
      setCustomUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleSendCustom = async (e) => {
    e.preventDefault();
    const targetUrl = customPreview || customUrl.trim();
    if (!targetUrl) {
      setCustomError('Upload a GIF file or paste a valid https:// GIF URL.');
      return;
    }
    if (!customPreview && !/^https?:\/\/.+/i.test(targetUrl)) {
      setCustomError('GIF URL must start with http:// or https://');
      return;
    }

    setCustomError('');
    await onSendGif(targetUrl);
    setCustomPreview('');
    setCustomUrl('');
  };

  return (
    <div className="mx-2 sm:mx-4 mb-2 rounded-2xl card-3d bg-[#fdf8f2] dark:bg-[#0b0e26] border border-[#F48C06]/35 dark:border-[#6A040F] overflow-hidden flex flex-col max-h-[340px]">
      {/* Header Tabs */}
      <div className="px-3 py-2 bg-gradient-to-r from-[#fff3dc] to-[#ffe6bf] dark:from-[#370617] dark:to-[#1a0822] border-b border-[#eddcc9] dark:border-[#370617] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('browse')}
            className={`px-3 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              tab === 'browse'
                ? 'bg-[#E85D04] text-white shadow-sm'
                : 'text-[#6A040F] dark:text-[#FFBA08] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            GIFs
          </button>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`px-3 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              tab === 'custom'
                ? 'bg-[#E85D04] text-white shadow-sm'
                : 'text-[#6A040F] dark:text-[#FFBA08] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload / URL
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close GIF picker"
          className="p-1 rounded-lg text-[#6A040F] dark:text-[#FFBA08] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {tab === 'browse' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search + Categories */}
          <div className="p-2.5 space-y-2 border-b border-[#eddcc9] dark:border-[#370617] shrink-0">
            <div className="input-3d relative flex items-center bg-white dark:bg-[#03071E] rounded-xl px-3 py-1.5 border border-[#e7d4c0] dark:border-[#370617]">
              <Search className="w-3.5 h-3.5 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveCat('');
                }}
                placeholder="Search GIFs (happy, laugh, love, dance, hi...)"
                className="w-full bg-transparent pl-2.5 pr-6 text-xs text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveCat('Trending');
                  }}
                  className="text-[#9D0208] dark:text-[#FAA307] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => handleCategoryClick(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    activeCat === cat.label
                      ? 'bg-[#E85D04] text-white shadow-sm'
                      : 'bg-white dark:bg-[#190a22] text-[#6A040F] dark:text-[#FAA307] border border-[#eddcc9] dark:border-[#370617] hover:border-[#E85D04]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* GIF Grid */}
          <div className="flex-1 overflow-y-auto p-2.5">
            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#7a5850] dark:text-[#cbb5ad]">
                <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
                Loading GIFs...
              </div>
            ) : error ? (
              <div className="py-8 text-center">
                <p className="text-xs text-[#D00000] dark:text-[#FFBA08] mb-2">{error}</p>
                <button
                  type="button"
                  onClick={() => setQuery((q) => (q ? `${q} ` : ''))}
                  className="btn-3d px-3 py-1 rounded-lg text-white text-xs font-bold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : gifs.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#7a5850] dark:text-[#cbb5ad]">
                No GIFs found. Try another keyword or upload your own GIF.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {gifs.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    disabled={sending}
                    onClick={() => onSendGif(gif.url)}
                    title={`Send ${gif.title} GIF`}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-black/10 dark:bg-black/40 border border-[#eddcc9] dark:border-[#370617] hover:border-[#E85D04] dark:hover:border-[#FFBA08] transition cursor-pointer disabled:opacity-50"
                  >
                    <img
                      src={gif.previewUrl || gif.url}
                      alt={gif.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold uppercase text-white">
                      {gif.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Custom Upload or Paste GIF URL */
        <form onSubmit={handleSendCustom} className="p-3.5 space-y-3 overflow-y-auto">
          {customError && (
            <div className="p-2 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08]">
              {customError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#370617] text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/35 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose .GIF File (max 2 MB)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/gif,image/webp"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          <div className="input-3d relative flex items-center bg-white dark:bg-[#03071E] rounded-xl px-3 py-2 border border-[#e7d4c0] dark:border-[#370617]">
            <Link2 className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
            <input
              type="url"
              value={customUrl}
              onChange={(e) => {
                setCustomUrl(e.target.value);
                setCustomPreview('');
              }}
              placeholder="Or paste GIF URL (https://...)"
              className="w-full bg-transparent pl-2.5 text-xs text-[#03071E] dark:text-[#fff8ef] outline-none"
            />
          </div>

          {(customPreview || /^https?:\/\/.+/i.test(customUrl.trim())) && (
            <div className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white/80 dark:bg-[#03071E]/80 border border-[#eddcc9] dark:border-[#370617]">
              <img
                src={customPreview || customUrl.trim()}
                alt="GIF preview"
                className="w-20 h-20 rounded-lg object-cover bg-black/10"
              />
              <button
                type="submit"
                disabled={sending}
                className="btn-3d px-4 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <SendHorizontal className="w-4 h-4" />
                )}
                Send GIF
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
