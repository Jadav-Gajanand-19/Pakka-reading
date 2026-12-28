import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, RefreshCw, X } from 'lucide-react';
import { IconCameraScan, IconUploadLcd } from './icons/PakkaIcons';

interface LiveCameraModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackUpload: () => void;
}

export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  onClose,
  onCapture,
  onFallbackUpload,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setStarting(true);
      setError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setError('Live camera access is not supported in this browser or context.');
        return;
      }

      try {
        let stream: MediaStream;
        try {
          // Try preferred facing mode first (rear camera on phones)
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fall back cleanly to any available desktop webcam
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setReady(true);
        }
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Please allow camera access in your browser bar or upload a photo.'
            : err instanceof DOMException && err.name === 'NotFoundError'
              ? 'No camera was detected on this device. You can upload a photo instead.'
              : 'Unable to start camera stream. Please check camera permissions or upload a photo.';
        setError(msg);
      } finally {
        setStarting(false);
      }
    },
    [stopStream],
  );

  useEffect(() => {
    if (open) {
      startCamera(facingMode);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          stopStream();
          onClose();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => {
        window.removeEventListener('keydown', onKey);
        stopStream();
      };
    }
    stopStream();
    return () => stopStream();
  }, [open, facingMode, startCamera, stopStream, onClose]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `bp-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopStream();
        onCapture(file);
        onClose();
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
          onClick={() => {
            stopStream();
            onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Live BP Monitor Camera Scanner"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-dark w-full max-w-xl overflow-hidden rounded-3xl text-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                  <IconCameraScan className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Live BP Monitor Scanner</h3>
                  <p className="text-[11px] text-cyan-200/80">
                    Align the monitor LCD screen inside the brackets
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                }}
                aria-label="Close camera"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Video Viewport */}
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${error ? 'hidden' : 'block'}`}
              />

              {/* Scan Reticle Brackets */}
              {!error && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                  <div className="relative h-full w-full max-w-sm rounded-2xl">
                    <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-4 border-t-4 border-cyan-300" />
                    <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-4 border-t-4 border-cyan-300" />
                    <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-cyan-300" />
                    <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-4 border-r-4 border-cyan-300" />
                    {ready && (
                      <div className="absolute inset-x-2 top-0 h-1 animate-scan rounded-full bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_16px_rgba(103,232,249,0.9)]" />
                    )}
                  </div>
                </div>
              )}

              {starting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/70 text-xs font-semibold text-cyan-200">
                  <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                  Starting camera…
                </div>
              )}

              {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <p className="max-w-sm text-sm font-medium text-slate-200">{error}</p>
                  <button
                    type="button"
                    onClick={() => {
                      stopStream();
                      onClose();
                      onFallbackUpload();
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
                  >
                    <IconUploadLcd className="h-4 w-4" />
                    Upload Photo Instead
                  </button>
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                disabled={starting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/15 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Flip Camera
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={handleCapture}
                disabled={!ready || Boolean(error)}
                className="btn-primary-gradient inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <IconCameraScan className="h-4 w-4" />
                Capture Reading
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                  onFallbackUpload();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/15"
              >
                <IconUploadLcd className="h-3.5 w-3.5" />
                Upload File
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
