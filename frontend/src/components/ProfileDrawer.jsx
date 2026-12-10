import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import { compressAvatarImage } from '../utils/imageUtils';
import Avatar from './Avatar';

export default function ProfileDrawer({ open, onClose }) {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [about, setAbout] = useState(user?.about || '');
  const [editingField, setEditingField] = useState(null); // 'name' | 'about' | null
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (open && user) {
      setName(user.name || '');
      setAbout(user.about || '');
      setEditingField(null);
      setError('');
      setSavedNotice('');
    }
  }, [open, user]);

  if (!open || !user) return null;

  const showNotice = (text) => {
    setSavedNotice(text);
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setError('');
    setSavedNotice('');
    try {
      const compressedDataUrl = await compressAvatarImage(file, 320);
      await updateProfile({ avatar_url: compressedDataUrl });
      showNotice('Profile picture updated');
    } catch (err) {
      setError(getErrorMessage(err, err?.message || 'Failed to update profile picture.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    setError('');
    setSavedNotice('');
    try {
      await updateProfile({ avatar_url: null });
      showNotice('Profile picture removed');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to remove profile picture.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    const trimmedName = name.trim();
    const trimmedAbout = about.trim();

    if (trimmedName.length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      await updateProfile({
        name: trimmedName,
        about: trimmedAbout || 'Hey there! I am using ChatWave.',
      });
      setEditingField(null);
      showNotice('Profile updated');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#fdf8f2] dark:bg-[#080a22] flex flex-col">
      {/* Header */}
      <div className="h-24 bg-gradient-to-br from-[#03071E] via-[#6A040F] to-[#E85D04] px-5 pb-4 flex items-end gap-5 text-white shrink-0 shadow-sm">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to chats"
          className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10 transition cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold">Profile</h2>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="py-7 flex flex-col items-center justify-center">
          <div className="relative group">
            <Avatar name={user.name} seed={user.email} src={user.avatar_url} size="xl" online />

            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              title="Change profile picture"
              aria-label="Change profile picture"
              className="btn-3d absolute -bottom-1 -right-1 w-9 h-9 rounded-full text-white flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
          </div>

          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#370617] text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:bg-[#fff3dc] dark:hover:bg-[#6A040F] transition cursor-pointer disabled:opacity-60"
            >
              {user.avatar_url ? 'Change Photo' : 'Add Profile Photo'}
            </button>

            {user.avatar_url && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleRemovePhoto}
                className="px-3 py-1.5 rounded-full bg-white dark:bg-[#202c33] text-xs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 shadow-sm hover:bg-red-50 dark:hover:bg-red-950/30 transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <p className="text-xs text-[#667781] dark:text-[#8696a0] mt-2.5">{user.email}</p>
        </div>

        {error && (
          <div className="mx-5 mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="mx-5 mb-4 p-2.5 rounded-xl bg-[#fff1d2] dark:bg-[#6A040F] text-xs font-bold text-[#03071E] dark:text-[#FFBA08] text-center shadow-sm">
            {savedNotice}
          </div>
        )}

        {/* Your Name */}
        <div className="bg-white dark:bg-[#0d0f29] px-6 py-4 shadow-sm border-y border-[#eddcc9] dark:border-[#370617]">
          <p className="text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] mb-2">Your Name</p>
          {editingField === 'name' ? (
            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                autoFocus
                className="flex-1 bg-transparent border-b-2 border-[#E85D04] dark:border-[#FFBA08] py-1 text-sm text-[#03071E] dark:text-[#fff8ef] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setName(user.name);
                  setEditingField(null);
                  setError('');
                }}
                aria-label="Cancel editing name"
                className="p-1.5 text-[#7a5850] hover:text-[#03071E] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={saving}
                aria-label="Save name"
                className="p-1.5 text-[#E85D04] dark:text-[#FFBA08] hover:text-[#DC2F02] cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] text-[#111b21] dark:text-[#e9edef] break-words">
                {user.name}
              </span>
              <button
                type="button"
                onClick={() => setEditingField('name')}
                aria-label="Edit name"
                className="p-1.5 rounded-full text-[#667781] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <p className="px-6 py-3 text-xs text-[#667781] dark:text-[#8696a0]">
          Your name and profile picture are visible to your ChatWave contacts.
        </p>

        {/* About */}
        <div className="bg-white dark:bg-[#0d0f29] px-6 py-4 shadow-sm border-y border-[#eddcc9] dark:border-[#370617]">
          <p className="text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] mb-2">About</p>
          {editingField === 'about' ? (
            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                maxLength={255}
                autoFocus
                className="flex-1 bg-transparent border-b-2 border-[#E85D04] dark:border-[#FFBA08] py-1 text-sm text-[#03071E] dark:text-[#fff8ef] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setAbout(user.about);
                  setEditingField(null);
                  setError('');
                }}
                aria-label="Cancel editing about"
                className="p-1.5 text-[#7a5850] hover:text-[#03071E] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={saving}
                aria-label="Save about"
                className="p-1.5 text-[#E85D04] dark:text-[#FFBA08] hover:text-[#DC2F02] cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] text-[#111b21] dark:text-[#e9edef] break-words">
                {user.about || 'Hey there! I am using ChatWave.'}
              </span>
              <button
                type="button"
                onClick={() => setEditingField('about')}
                aria-label="Edit about"
                className="p-1.5 rounded-full text-[#667781] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
