import { useState } from 'react';
import {
  ImagePlus,
  Loader2,
  MapPin,
  Music,
  Play,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { BtsMember } from '../data/btsData';
import { playClip, stopAudio } from '../utils/audioPlayer';
import {
  compressImageToDataUrl,
  fileToDataUrl,
  saveAudioBlobToIdb,
} from '../utils/customStorage';
import type { UserCoordinates } from './RadarView';

interface AddCharacterModalProps {
  userLocation: UserCoordinates | null;
  onSaveCharacter: (character: BtsMember) => void;
  onClose: () => void;
}

interface ItunesResult {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
  artworkUrl60?: string;
}

const DEFAULT_LAT = 23.0225;
const DEFAULT_LNG = 72.5714;
const MAX_LOCALSTORAGE_AUDIO_BYTES = 500 * 1024;

export function AddCharacterModal({
  userLocation,
  onSaveCharacter,
  onClose,
}: AddCharacterModalProps) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [clue, setClue] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);

  // Song Picker state
  const [searchTerm, setSearchTerm] = useState('');
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [songResults, setSongResults] = useState<ItunesResult[]>([]);
  const [songSearchError, setSongSearchError] = useState<string | null>(null);
  const [selectedAudioSrc, setSelectedAudioSrc] = useState('');
  const [selectedAudioLabel, setSelectedAudioLabel] = useState('');
  const [uploadedAudioFile, setUploadedAudioFile] = useState<File | null>(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(null);

  // Location Pin state
  const [latInput, setLatInput] = useState(
    userLocation ? userLocation.lat.toFixed(6) : String(DEFAULT_LAT)
  );
  const [lngInput, setLngInput] = useState(
    userLocation ? userLocation.lng.toFixed(6) : String(DEFAULT_LNG)
  );
  const [locating, setLocating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    stopAudio();
    onClose();
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoLoading(true);
    setFormError(null);
    try {
      const compressed = await compressImageToDataUrl(file, 400, 0.8);
      setPhotoDataUrl(compressed);
    } catch {
      setFormError('Could not process that image. Please try another photo.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleSearchSongs = async () => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return;
    setSearchingSongs(true);
    setSongSearchError(null);
    stopAudio();
    setPlayingPreviewUrl(null);

    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          trimmed
        )}&entity=song&limit=3`
      );
      if (!res.ok) {
        throw new Error('iTunes search failed');
      }
      const data = await res.json();
      const results = (data?.results ?? []).filter(
        (item: ItunesResult) => Boolean(item.previewUrl)
      ) as ItunesResult[];
      setSongResults(results);
      if (results.length === 0) {
        setSongSearchError('No song previews found. Try another search term.');
      }
    } catch {
      setSongSearchError('Could not reach iTunes Search API.');
    } finally {
      setSearchingSongs(false);
    }
  };

  const handleTogglePreview = (previewUrl: string) => {
    if (playingPreviewUrl === previewUrl) {
      stopAudio();
      setPlayingPreviewUrl(null);
    } else {
      void playClip(previewUrl);
      setPlayingPreviewUrl(previewUrl);
    }
  };

  const handleAudioFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopAudio();
    setPlayingPreviewUrl(null);
    setUploadedAudioFile(file);
    setSelectedAudioSrc('');
    setSelectedAudioLabel(file.name);
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setFormError('Geolocation is not supported on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLngInput(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setFormError('Unable to get current GPS coordinates.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please enter a character name.');
      return;
    }

    const lat = Number.parseFloat(latInput);
    const lng = Number.parseFloat(lngInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setFormError('Please enter valid latitude and longitude numbers.');
      return;
    }

    setSaving(true);
    stopAudio();

    try {
      const id = `custom-${Date.now()}`;
      let finalAudioPath = selectedAudioSrc;

      if (uploadedAudioFile) {
        if (uploadedAudioFile.size > MAX_LOCALSTORAGE_AUDIO_BYTES) {
          const idbKey = `audio-${id}`;
          await saveAudioBlobToIdb(idbKey, uploadedAudioFile);
          finalAudioPath = `idb:${idbKey}`;
        } else {
          finalAudioPath = await fileToDataUrl(uploadedAudioFile);
        }
      }

      const trimmedClue =
        clue.trim() || `${trimmedName}'s signal is glowing nearby...`;

      const newCharacter: BtsMember = {
        id,
        stageName: trimmedName,
        title: title.trim() || 'Custom Collectible',
        clue: trimmedClue,
        lat,
        lng,
        photoPath: photoDataUrl,
        audioPath: finalAudioPath,
        accentColor: '#9b51e0',
        quote: trimmedClue,
        isCustom: true,
      };

      onSaveCharacter(newCharacter);
      onClose();
    } catch {
      setFormError('Failed to save custom character. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-character-title"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#9b51e0]/45 bg-[#160a28] p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="add-character-title" className="text-lg font-extrabold text-white">
              + Add Custom Character
            </h2>
            <p className="text-xs text-purple-300/80">
              Add BTS eras, pets, friends, or any collectible
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-full bg-white/10 p-1.5 text-purple-200 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name & Subtitle/Clue */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-purple-200">
                Character Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Yeontan"
                className="w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-purple-200">
                Subtitle / Badge
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Tannie"
                className="w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-purple-200">
              Radar Clue
            </label>
            <input
              type="text"
              value={clue}
              onChange={(e) => setClue(e.target.value)}
              placeholder="Fluffy Pomeranian spotted nearby..."
              className="w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
            />
          </div>

          {/* Photo Upload from Phone */}
          <div className="rounded-2xl border border-[#9b51e0]/25 bg-[#1a0d2e]/80 p-3">
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
              <ImagePlus className="h-4 w-4" />
              Photo (Auto-compressed for mobile)
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#9b51e0]/40 bg-[#0d0618] text-[10px] text-purple-300/60">
                {photoLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#f5c542]" />
                ) : photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  'No photo'
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="block w-full text-[11px] text-purple-200 file:mr-3 file:rounded-lg file:border-0 file:bg-[#9b51e0] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:brightness-110"
              />
            </div>
          </div>

          {/* Song Picker: Option A (iTunes Search) + Option B (Upload Audio) */}
          <div className="space-y-3 rounded-2xl border border-[#9b51e0]/25 bg-[#1a0d2e]/80 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
                <Music className="h-4 w-4" />
                Celebration Song
              </span>
              {selectedAudioLabel && (
                <span className="max-w-[150px] truncate rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  ✓ {selectedAudioLabel}
                </span>
              )}
            </div>

            {/* Option A: Instant Song Search */}
            <div className="flex gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search song + artist (e.g. Dynamite BTS)"
                className="flex-1 rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-3 py-2 text-xs text-white placeholder-purple-400/50 focus:border-[#f5c542] focus:outline-none"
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
                Search Preview
              </button>
            </div>

            {songSearchError && (
              <p className="text-[11px] text-rose-300">{songSearchError}</p>
            )}

            {songResults.length > 0 && (
              <div className="space-y-1.5">
                {songResults.map((track) => {
                  const isSelected =
                    !uploadedAudioFile && selectedAudioSrc === track.previewUrl;
                  const isPlaying = playingPreviewUrl === track.previewUrl;
                  return (
                    <div
                      key={track.trackId}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2 transition ${
                        isSelected
                          ? 'border-[#f5c542] bg-[#f5c542]/10'
                          : 'border-[#9b51e0]/20 bg-[#0d0618]/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedAudioFile(null);
                          setSelectedAudioSrc(track.previewUrl);
                          setSelectedAudioLabel(track.trackName);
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
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#9b51e0]/25 px-2.5 py-1 text-[11px] font-semibold text-purple-100 hover:bg-[#9b51e0]/45"
                      >
                        {isPlaying ? (
                          <>
                            <Square className="h-3 w-3 text-[#f5c542]" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 text-[#f5c542]" />
                            Test
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Option B: Upload Audio File */}
            <div className="border-t border-[#9b51e0]/20 pt-2.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-purple-200">
                <Upload className="h-3.5 w-3.5 text-[#9b51e0]" />
                Or upload .mp3 / .m4a from phone
              </label>
              <input
                type="file"
                accept="audio/*"
                onChange={handleAudioFileUpload}
                className="block w-full text-[11px] text-purple-200 file:mr-3 file:rounded-lg file:border-0 file:bg-[#2a144a] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-purple-100 hover:file:bg-[#3a1c63]"
              />
            </div>
          </div>

          {/* Location Pin */}
          <div className="space-y-2.5 rounded-2xl border border-[#9b51e0]/25 bg-[#1a0d2e]/80 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5c542]">
                <MapPin className="h-4 w-4" />
                Location Pin
              </span>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={locating}
                className="inline-flex items-center gap-1 rounded-lg border border-[#f5c542]/40 bg-[#f5c542]/15 px-2.5 py-1 text-[11px] font-semibold text-[#f5c542] hover:bg-[#f5c542]/25 disabled:opacity-50"
              >
                {locating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <MapPin className="h-3 w-3" />
                )}
                Use My Current GPS Location
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] text-purple-300">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  className="w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-2.5 py-1.5 text-xs text-white focus:border-[#f5c542] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-purple-300">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  className="w-full rounded-xl border border-[#9b51e0]/35 bg-[#0d0618] px-2.5 py-1.5 text-xs text-white focus:border-[#f5c542] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {formError && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || photoLoading}
            className="w-full rounded-2xl bg-gradient-to-r from-[#9b51e0] to-[#f5c542] py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-95 disabled:opacity-60"
          >
            {saving ? 'Saving Character...' : 'Save Character to Radar'}
          </button>
        </form>
      </div>
    </div>
  );
}
