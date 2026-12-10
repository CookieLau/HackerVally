'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCESSORIES,
  HAIR_PALETTE,
  HOODIE_PALETTE,
  SKIN_PALETTE,
} from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { extractAvatarFromImage } from '@/lib/photoToAvatar';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import { PixelAvatarPreview } from '@/components/PixelAvatarPreview';
import type { AvatarAccessory, AvatarConfig } from '@/types';

export interface AvatarModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type BuilderMode = 'manual' | 'photo';

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function AvatarModal({ isOpen, onClose }: AvatarModalProps) {
  const { tr } = useI18n();
  const { guest, updateGuest } = useVenue();

  const [mode, setMode] = useState<BuilderMode>('manual');
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>(guest.avatar);
  const [displayName, setDisplayName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? '');
  const [personalUrl, setPersonalUrl] = useState(guest.personalUrl ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);

  // Camera & extraction state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  // Sync draft state only when modal transitions to open, and tear down camera when it closes.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDraftAvatar(guest.avatar);
      setDisplayName(guest.name);
      setEmail(guest.email ?? '');
      setPersonalUrl(guest.personalUrl ?? '');
      setUrlError(null);
      setCameraError(null);
      setPhotoStatus(null);
      setMode('manual');
    } else if (!isOpen && wasOpenRef.current) {
      stopCamera();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, guest, stopCamera]);

  // Ensure camera tracks stop on unmount or when switching away from photo mode.
  useEffect(() => {
    if (mode !== 'photo') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [mode, stopCamera]);

  // Close on Escape key.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stopCamera]);

  // Attach active MediaStream to <video> element once mounted.
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {
        // Ignore autoplay promise rejections when muted playsInline is already set.
      });
    }
  }, [cameraActive]);

  if (!isOpen) {
    return null;
  }

  const startCamera = async () => {
    setCameraError(null);
    setPhotoStatus(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        tr(
          'Camera API is unavailable in this browser. Upload a photo or use Manual Builder instead.',
          '当前浏览器不支持摄像头调用，请上传照片或使用手动捏脸。'
        )
      );
      return;
    }

    try {
      setCameraStarting(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      stopCamera();
      setCameraError(
        tr(
          'Camera permission denied or no camera detected. You can upload a photo or switch to Manual Builder.',
          '摄像头权限被拒绝或未检测到设备，您可以上传照片或切换为手动捏脸。'
        )
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const handleCaptureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError(
        tr(
          'Camera frame is not ready yet. Please wait a moment and try again.',
          '摄像头画面尚未就绪，请稍候重试。'
        )
      );
      return;
    }

    const extracted = extractAvatarFromImage(video);
    setDraftAvatar(extracted);
    stopCamera();
    setPhotoStatus(
      tr(
        'Extracted pixel features from your snapshot! Fine-tune colors or accessories below.',
        '已从快照提取像素特征！您可以在下方继续微调配色与配饰。'
      )
    );
    setMode('manual');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const extracted = extractAvatarFromImage(img);
        setDraftAvatar(extracted);
        stopCamera();
        setPhotoStatus(
          tr(
            'Extracted pixel features from your photo! Fine-tune colors or accessories below.',
            '已从照片提取像素特征！您可以在下方继续微调配色与配饰。'
          )
        );
        setMode('manual');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setCameraError(
        tr(
          'Could not read that image file. Please try another PNG, JPG, or WebP photo.',
          '无法读取该图片文件，请尝试其他 PNG、JPG 或 WebP 照片。'
        )
      );
    };

    img.src = objectUrl;
  };

  const handleRandomize = () => {
    setPhotoStatus(null);
    setDraftAvatar({
      skinColor: pickRandom(SKIN_PALETTE),
      hairColor: pickRandom(HAIR_PALETTE),
      hoodieColor: pickRandom(HOODIE_PALETTE),
      accessory: pickRandom(ACCESSORIES).id,
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim() || guest.name;
    const cleanEmail = email.trim();
    const rawPersonalUrl = personalUrl.trim();
    let cleanPersonalUrl: string | undefined;

    if (rawPersonalUrl) {
      const parsed = sanitizeDemoUrl(rawPersonalUrl);
      if (!parsed.valid) {
        setUrlError(
          tr(
            parsed.error ?? 'Please enter a valid website URL (e.g. https://your-site.com)',
            '请输入有效的个人网页地址（例如 https://your-site.com）'
          )
        );
        return;
      }
      cleanPersonalUrl = parsed.url;
    }

    setUrlError(null);
    updateGuest({
      name: cleanName,
      email: cleanEmail ? cleanEmail : undefined,
      personalUrl: cleanPersonalUrl,
      avatar: draftAvatar,
    });
    stopCamera();
    onClose();
  };

  const selectedAccessory = ACCESSORIES.find((a) => a.id === draftAvatar.accessory);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-modal-title"
        className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-emerald-500/40 bg-[#0b1117] text-slate-100 shadow-[0_0_40px_rgba(16,185,129,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-[#0b1117]/95 px-5 py-3.5 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="avatar-modal-title"
                className="text-base font-bold tracking-tight text-white"
              >
                {tr('Pixel Avatar Studio', '像素形象工坊')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  'Customize your builder avatar or extract from a selfie',
                  '手动定制你的极客小人，或用照片即时提取像素形象'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={tr('Close modal', '关闭弹窗')}
            className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {/* Top Preview + Identity Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_1fr]">
            {/* Live Pixel Preview Card */}
            <div className="flex flex-col items-center justify-between rounded-xl border border-slate-800 bg-[#090d12] p-4">
              <div className="relative flex h-28 w-28 items-center justify-center rounded-lg border border-emerald-500/25 bg-[radial-gradient(circle_at_center,rgba(34,197,94,0.12),transparent_70%)]">
                <PixelAvatarPreview avatar={draftAvatar} size={96} />
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-xs font-semibold text-emerald-400">
                  {selectedAccessory
                    ? tr(selectedAccessory.labelEn, selectedAccessory.labelZh)
                    : ''}
                </div>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  <RefreshCw className="h-3 w-3" />
                  {tr('Randomize', '随机生成')}
                </button>
              </div>
            </div>

            {/* Guest Profile Fields + Mode Tabs */}
            <div className="flex flex-col justify-between gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {tr('Display Name', '显示昵称')}
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={guest.name}
                    className="w-full rounded-lg border border-slate-700 bg-[#090d12] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {tr('Email (optional)', '邮箱（选填）')}
                  </label>
                  <input
                    type="email"
                    maxLength={80}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={tr('builder@example.com', 'builder@example.com')}
                    className="w-full rounded-lg border border-slate-700 bg-[#090d12] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {tr('Personal Website (optional)', '个人网页（选填）')}
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={personalUrl}
                    onChange={(e) => {
                      setPersonalUrl(e.target.value);
                      if (urlError) setUrlError(null);
                    }}
                    placeholder="https://your-site.com"
                    className={`w-full rounded-lg border bg-[#090d12] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none transition ${
                      urlError
                        ? 'border-amber-500 focus:border-amber-400'
                        : 'border-slate-700 focus:border-emerald-500'
                    }`}
                  />
                  {urlError && (
                    <p className="mt-1 text-xs text-amber-300">{urlError}</p>
                  )}
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-[#090d12] p-1">
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                    mode === 'manual'
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {tr('Manual Builder', '手动捏小人')}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('photo')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                    mode === 'photo'
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {tr('Take / Upload Photo', '拍照 / 上传照片')}
                </button>
              </div>
            </div>
          </div>

          {/* Extraction success banner (persists when fine-tuning in Manual mode) */}
          {photoStatus && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{photoStatus}</span>
              </div>
              {mode === 'manual' && (
                <button
                  type="button"
                  onClick={() => setMode('photo')}
                  className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
                >
                  {tr('Retake / Upload', '重新拍照/上传')}
                </button>
              )}
            </div>
          )}

          {/* Mode 1: Photo / Camera Extraction */}
          {mode === 'photo' && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#090d12] p-4">
              {/* Privacy Note */}
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5 text-xs text-slate-300">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {tr(
                    'Privacy First: Your raw photo stays 100% on your device for instant pixel feature extraction and is never uploaded, stored, or shared.',
                    '隐私保护：您的原始照片仅在本地设备即时提取像素特征，绝不上传、存储或分享。'
                  )}
                </span>
              </div>

              {cameraError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <span>{cameraError}</span>
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-100 transition hover:bg-amber-500/30"
                  >
                    {tr('Switch to Manual', '切换手动捏脸')}
                  </button>
                </div>
              )}

              {/* Live Camera Preview or Action Controls */}
              {cameraActive ? (
                <div className="space-y-3">
                  <div className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-xl border-2 border-emerald-500/60 bg-black">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full -scale-x-100 object-cover"
                    />
                    <div className="pointer-events-none absolute inset-4 rounded-lg border border-dashed border-emerald-400/50" />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCaptureFromCamera}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                    >
                      <Camera className="h-4 w-4" />
                      {tr('Capture & Pixelate', '拍照并生成像素形象')}
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:text-white"
                    >
                      {tr('Stop Camera', '关闭摄像头')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={startCamera}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-center transition hover:border-emerald-400 hover:bg-emerald-500/15 disabled:opacity-60"
                  >
                    <Camera className="h-6 w-6 text-emerald-400" />
                    <div className="text-sm font-semibold text-white">
                      {cameraStarting
                        ? tr('Starting Camera…', '正在启动摄像头…')
                        : tr('Take Photo', '打开摄像头拍照')}
                    </div>
                    <div className="text-xs text-slate-400">
                      {tr(
                        'Live webcam preview with instant capture',
                        '实时画面预览，一键拍照提取'
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 p-5 text-center transition hover:border-emerald-500/50 hover:bg-slate-800/80"
                  >
                    <ImagePlus className="h-6 w-6 text-sky-400" />
                    <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <Upload className="h-3.5 w-3.5" />
                      {tr('Upload Photo', '上传本地照片')}
                    </div>
                    <div className="text-xs text-slate-400">
                      {tr(
                        'Select any portrait image (PNG, JPG, WebP)',
                        '选择任意人像照片 (PNG, JPG, WebP)'
                      )}
                    </div>
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          )}

          {/* Mode 2: Manual Builder (Swatches + Accessories) */}
          {mode === 'manual' && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#090d12] p-4">
              {/* Skin Color */}
              <PaletteRow
                label={tr('Skin Tone', '肤色')}
                colors={SKIN_PALETTE}
                selected={draftAvatar.skinColor}
                onSelect={(skinColor) =>
                  setDraftAvatar((prev) => ({ ...prev, skinColor }))
                }
              />

              {/* Hair Color */}
              <PaletteRow
                label={tr('Hair Color', '发色')}
                colors={HAIR_PALETTE}
                selected={draftAvatar.hairColor}
                onSelect={(hairColor) =>
                  setDraftAvatar((prev) => ({ ...prev, hairColor }))
                }
              />

              {/* Hoodie Color */}
              <PaletteRow
                label={tr('Hoodie Color', '卫衣配色')}
                colors={HOODIE_PALETTE}
                selected={draftAvatar.hoodieColor}
                onSelect={(hoodieColor) =>
                  setDraftAvatar((prev) => ({ ...prev, hoodieColor }))
                }
              />

              {/* Accessories */}
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {tr('Accessory', '配饰')}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {ACCESSORIES.map((item) => {
                    const active = draftAvatar.accessory === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setDraftAvatar((prev) => ({
                            ...prev,
                            accessory: item.id as AvatarAccessory,
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_12px_rgba(34,197,94,0.2)]'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        {tr(item.labelEn, item.labelZh)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              {tr('Cancel', '取消')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 shadow-[0_0_18px_rgba(34,197,94,0.35)] transition hover:bg-emerald-400"
            >
              <Check className="h-4 w-4" />
              {tr('Save Avatar', '保存形象')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PaletteRow({
  label,
  colors,
  selected,
  onSelect,
}: {
  label: string;
  colors: readonly string[];
  selected: string;
  onSelect: (hex: string) => void;
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className="flex flex-wrap gap-2">
        {colors.map((hex) => {
          const isSelected = selected.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              onClick={() => onSelect(hex)}
              style={{ backgroundColor: hex }}
              className={`relative h-8 w-8 rounded-lg border-2 transition ${
                isSelected
                  ? 'scale-110 border-emerald-400 ring-2 ring-emerald-400/40'
                  : 'border-slate-700 hover:scale-105 hover:border-slate-400'
              }`}
            >
              {isSelected && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="h-2 w-2 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default AvatarModal;
