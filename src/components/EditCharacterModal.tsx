import { useEffect, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  Music,
  Play,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BtsMember } from '../data/btsData';
import { playClip, stopAudio, unlockAudio } from '../utils/audioPlayer';
import {
  compressImageToDataUrl,
  type CharacterMediaOverride,
} from '../utils/customStorage';
import { deleteMedia, getMedia, saveMedia } from '../utils/mediaStore';

interface EditCharacterModalProps {
  member: BtsMember;
  override?: CharacterMediaOverride;
  onSaveOverride: (memberId: string, next: CharacterMediaOverride) => void;
  onClose: () => void;
}

interface ItunesResult {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
}

interface ExtraPhotoItem {
  key: string;
  dataUrl: string;
}

export function EditCharacterModal({
  member,
  override,
  onSaveOverride,
  onClose,
}: EditCharacterModalProps) {
  const [extraPhotos, setExtraPhotos] = useState<ExtraPhotoItem[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const [customAudioUrl, setCustomAudioUrl] = useState<string | undefined>(
    override?.customAudioUrl
  );
  const [customSongTitle, setCustomSongTitle] = useState<string | undefined>(
    override?.customSongTitle
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [songResults, setSongResults] = useState<ItunesResult[]>([]);
  const [songError, setSongError] = useState<string | null>(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const keys = override?.extraPhotoKeys ?? [];
    if (keys.length === 0) return;

    let active = true;
    setLoadingPhotos(true);
    void Promise.all(
      keys.map(async (key) => {
        const dataUrl = await getMedia<string>(key);
        return dataUrl ? { key, dataUrl } : null;
      })
    ).then((items) => {
      if (!active) return;
      setExtraPhotos(items.filter((i): i is ExtraPhotoItem => i !== null));
      setLoadingPhotos(false);
    });

    return () => {
      active = false;
    };
  }, [override]);

  const handleClose = () => {
    stopAudio();
    onClose();
  };

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setUploadingPhotos(true);
    setSongError(null);
    try {
      const added: ExtraPhotoItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const compressed = await compressImageToDataUrl(files[i], 450, 0.82);
        const key = `photo-${member.id}-${Date.now()}-${i}`;
        await saveMedia(key, compressed);
        added.push({ key, dataUrl: compressed });
      }
      setExtraPhotos((prev) => [...prev, ...added]);
    } catch {
      setSongError('Could not process or save one of the selected photos.');
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleRemoveExtraPhoto = async (item: ExtraPhotoItem) => {
    await deleteMedia(item.key);
    setExtraPhotos((prev) => prev.filter((p) => p.key !== item.key));
  };

  const handleSearchSongs = async () => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return;
    setSearchingSongs(true);
    setSongError(null);
    stopAudio();
    setPlayingPreviewUrl(null);

    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          trimmed
        )}&entity=song&limit=3`
      );
      if (!res.ok) throw new Error('Search failed');
      const data = await res.json();
      const results = (data?.results ?? []).filter(
        (item: ItunesResult) => Boolean(item.previewUrl)
      ) as ItunesResult[];
      setSongResults(results);
      if (results.length === 0) {
        setSongError('No song previews found. Try another search.');
      }
    } catch {
      setSongError('Could not reach iTunes Search API.');
    } finally {
      setSearchingSongs(false);
    }
  };

  const handleTogglePreview = (url: string) => {
    unlockAudio();
    if (playingPreviewUrl === url) {
      stopAudio();
      setPlayingPreviewUrl(null);
    } else {
      void playClip(url);
      setPlayingPreviewUrl(url);
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopAudio();
    setPlayingPreviewUrl(null);
    setSaving(true);

    try {
      if (customAudioUrl?.startsWith('media:')) {
        await deleteMedia(customAudioUrl.slice(6));
      }
      const key = `audio-${member.id}-${Date.now()}`;
      await saveMedia(key, file);
      setCustomAudioUrl(`media:${key}`);
      setCustomSongTitle(file.name);
    } catch {
      setSongError('Failed to save audio file.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetSong = () => {
    if (customAudioUrl?.startsWith('media:')) {
      void deleteMedia(customAudioUrl.slice(6));
    }
    setCustomAudioUrl(undefined);
    setCustomSongTitle(undefined);
  };

  const handleSave = () => {
    stopAudio();
    onSaveOverride(member.id, {
      extraPhotoKeys: extraPhotos.map((p) => p.key),
      customAudioUrl,
      customSongTitle,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border border-white/15 bg-[#160b26] p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Edit {member.stageName} ✏️
            </h2>
            <p className="text-xs text-purple-300/80">
              Add multiple photos (randomized on encounter) & custom song
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close editor"
            className="rounded-full bg-white/10 p-1.5 text-purple-200 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Multi-Photo Gallery */}
          <div className="rounded-2xl border border-white/10 bg-[#1a0d2e]/85 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
                <ImagePlus className="h-4 w-4" />
                Photo Pool ({(member.photoPath ? 1 : 0) + extraPhotos.length})
              </span>
              <label className="cursor-pointer rounded-lg bg-[#9b51e0] px-3 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110">
                {uploadingPhotos ? 'Saving...' : '+ Add Photos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleAddPhotos}
                  className="hidden"
                />
              </label>
            </div>

            {loadingPhotos ? (
              <div className="flex items-center justify-center py-6 text-xs text-purple-300">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading saved photos...
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {member.photoPath && (
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/20 bg-[#0d0618]">
                    <img
                      src={member.photoPath}
                      alt={member.stageName}
                      className="h-full w-full object-cover object-top"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[9px] font-semibold text-purple-200">
                      Default
                    </span>
                  </div>
                )}

                {extraPhotos.map((item, idx) => (
                  <div
                    key={item.key}
                    className="relative aspect-[3/4] overflow-hidden rounded-xl border border-[#f5c542]/45 bg-[#0d0618]"
                  >
                    <img
                      src={item.dataUrl}
                      alt={`${member.stageName} extra ${idx + 1}`}
                      className="h-full w-full object-cover object-top"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRemoveExtraPhoto(item)}
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-rose-300 hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Song Customizer */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#1a0d2e]/85 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
                <Music className="h-4 w-4" />
                Celebration Song
              </span>
              {customAudioUrl && (
                <button
                  type="button"
                  onClick={handleResetSong}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Default
                </button>
              )}
            </div>

            {customSongTitle && (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                ✓ Active Song: {customSongTitle}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search song via iTunes..."
                className="flex-1 rounded-xl border border-white/15 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSearchSongs}
                disabled={searchingSongs}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#9b51e0] px-3 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
              >
                {searchingSongs ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Search
              </button>
            </div>

            {songError && (
              <p className="text-[11px] text-rose-300">{songError}</p>
            )}

            {songResults.length > 0 && (
              <div className="space-y-1.5">
                {songResults.map((track) => {
                  const isSelected = customAudioUrl === track.previewUrl;
                  const isPlaying = playingPreviewUrl === track.previewUrl;
                  return (
                    <div
                      key={track.trackId}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2 ${
                        isSelected
                          ? 'border-[#f5c542] bg-[#f5c542]/10'
                          : 'border-white/10 bg-[#0d0618]/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCustomAudioUrl(track.previewUrl);
                          setCustomSongTitle(`${track.trackName} — ${track.artistName}`);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-bold text-white">
                          {track.trackName}
                        </p>
                        <p className="truncate text-[10px] text-purple-300/80">
                          {track.artistName}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTogglePreview(track.previewUrl)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#9b51e0]/25 px-2.5 py-1 text-[11px] font-semibold text-purple-100"
                      >
                        {isPlaying ? (
                          <>
                            <Square className="h-3 w-3 text-[#f5c542]" />
                            Preview
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 text-[#f5c542]" />
                            Preview
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-white/10 pt-2.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-purple-200">
                <Upload className="h-3.5 w-3.5 text-[#9b51e0]" />
                Or upload audio file from phone
              </label>
              <input
                type="file"
                accept="audio/*"
                onChange={handleUploadAudio}
                className="block w-full text-[11px] text-purple-200 file:mr-3 file:rounded-lg file:border-0 file:bg-[#2a144a] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-purple-100 hover:file:bg-[#3a1c63]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || uploadingPhotos}
            className="w-full rounded-2xl bg-gradient-to-r from-[#9b51e0] to-[#f5c542] py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-95 disabled:opacity-60"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
