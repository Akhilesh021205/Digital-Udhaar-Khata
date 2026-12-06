import { useState, useRef, useEffect } from 'react';
import { HiOutlineCamera, HiOutlineUpload, HiOutlineTrash, HiOutlineCheckCircle, HiOutlineX } from 'react-icons/hi';
import { toast } from 'react-toastify';

const compressDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => resolve(reader.result);
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

export default function ProofPhotoInput({
  value = '',
  onChange,
  label = 'Proof Photo (Optional — Product / Bill / Handover)',
}) {
  const uploadInputRef = useRef(null);
  const captureInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen]);

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be smaller than 10MB.');
      e.target.value = '';
      return;
    }

    setProcessing(true);
    try {
      const compressed = await compressDataUrl(file);
      onChange?.(compressed);
    } catch {
      toast.error('Failed to process selected image.');
    } finally {
      setProcessing(false);
      e.target.value = '';
    }
  };

  const handleOpenCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      captureInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      // Fallback to native file camera picker when webcam API is blocked or unavailable
      captureInputRef.current?.click();
    }
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast.error('Camera feed not ready yet.');
      return;
    }

    const maxDim = 1280;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      onChange?.(canvas.toDataURL('image/jpeg', 0.82));
    }
    stopCamera();
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-slate-gray uppercase tracking-wider">
        {label}
      </label>

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileSelected}
      />
      <input
        ref={captureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileSelected}
      />

      {!value ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={processing}
            onClick={() => uploadInputRef.current?.click()}
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-soft-white hover:bg-orange/10 border border-dashed border-soft-gray hover:border-orange text-deep-navy hover:text-orange rounded-xl text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            <HiOutlineUpload size={16} className="text-orange shrink-0" />
            <span>{processing ? 'Processing...' : 'Upload Photo'}</span>
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={handleOpenCamera}
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-soft-white hover:bg-emerald-500/10 border border-dashed border-soft-gray hover:border-emerald-600 text-deep-navy hover:text-emerald-700 rounded-xl text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            <HiOutlineCamera size={16} className="text-emerald-600 shrink-0" />
            <span>Take Photo</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-soft-white/80 border border-soft-gray/80">
          <div className="w-16 h-16 shrink-0 rounded-lg overflow-hidden border border-soft-gray bg-pure-white">
            <img src={value} alt="Udhaar Proof" className="w-full h-full object-cover block" />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
              <HiOutlineCheckCircle size={14} />
              <span>Proof photo attached</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="px-2.5 py-1 text-[11px] font-bold bg-pure-white hover:bg-slate-100 text-deep-navy border border-soft-gray rounded-lg cursor-pointer transition-colors"
              >
                Upload New
              </button>
              <button
                type="button"
                onClick={handleOpenCamera}
                className="px-2.5 py-1 text-[11px] font-bold bg-pure-white hover:bg-emerald-50 text-emerald-700 border border-soft-gray rounded-lg cursor-pointer transition-colors"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={() => onChange?.('')}
                className="px-2.5 py-1 text-[11px] font-bold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1"
              >
                <HiOutlineTrash size={12} />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {cameraOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-pure-white rounded-2xl border border-soft-gray shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-soft-gray">
              <span className="text-sm font-bold text-deep-navy flex items-center gap-2">
                <HiOutlineCamera size={16} className="text-emerald-600" />
                Capture Proof Photo
              </span>
              <button
                type="button"
                onClick={stopCamera}
                className="p-1 rounded-lg bg-transparent border-none text-slate-gray hover:text-deep-navy cursor-pointer"
              >
                <HiOutlineX size={18} />
              </button>
            </div>
            <div className="bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 p-3.5 bg-soft-white">
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 rounded-xl border border-soft-gray bg-pure-white text-slate-gray text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSnapPhoto}
                className="px-4 py-2 rounded-xl border-none bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <HiOutlineCamera size={15} />
                Capture Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

