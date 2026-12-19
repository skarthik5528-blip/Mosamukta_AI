import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  onCaptureConfirmed: (dataUrl: string) => void;
  onFallbackUpload: () => void;
  onClose: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onCaptureConfirmed,
  onFallbackUpload,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setIsReady(false);
    stopStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is not supported in this browser. Please upload an image instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsReady(true);
    } catch {
      setCameraError(
        'Camera permission was denied or no camera was found. You can upload an image file instead.'
      );
    }
  };

  useEffect(() => {
    void startCamera();
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setCapturedUrl(dataUrl);
    stopStream();
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    void startCamera();
  };

  const handleConfirm = () => {
    if (capturedUrl) {
      stopStream();
      onCaptureConfirmed(capturedUrl);
    }
  };

  const handleClose = () => {
    stopStream();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Camera Capture"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#4F6F52]" />
            Take Photo
          </h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {cameraError ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900 space-y-3">
              <p>{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onFallbackUpload();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F6F52] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Image Instead
              </button>
            </div>
          ) : capturedUrl ? (
            <img
              src={capturedUrl}
              alt="Captured preview"
              className="w-full max-h-80 object-contain rounded-xl bg-slate-950"
            />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full max-h-80 rounded-xl bg-slate-950 object-cover"
            />
          )}

          {!cameraError && (
            <div className="flex items-center justify-end gap-2">
              {capturedUrl ? (
                <>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Use Photo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!isReady}
                  onClick={handleCapture}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture Photo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
