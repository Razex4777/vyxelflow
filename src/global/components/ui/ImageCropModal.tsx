import { useState, useCallback } from 'react';
import Cropper, { Area, Point } from 'react-easy-crop';
import { X, Crop, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface ImageCropModalProps {
    isOpen: boolean;
    onClose: () => void;
    imageSrc: string;
    onCropComplete: (croppedBlob: Blob) => void;
    /** Aspect ratio: 1 for avatar (square), 3 for banner (wide) */
    aspectRatio?: number;
    /** Title shown in modal header */
    title?: string;
    /** Shape of crop area */
    cropShape?: 'rect' | 'round';
}

/**
 * Creates a cropped image from the source
 */
async function getCroppedImg(
    imageSrc: string,
    pixelCrop: Area
): Promise<Blob | null> {
    const image = new Image();
    // IMPORTANT: Set crossOrigin BEFORE src to ensure CORS headers are requested
    image.crossOrigin = 'anonymous';
    image.src = imageSrc;

    await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = pixelCrop.width;
    canvas.height = pixelCrop.height;

    ctx.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
    );

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error('Failed to convert canvas to Blob - possible tainted canvas or CORS issue'));
                }
            },
            'image/jpeg',
            0.92
        );
    });
}

export const ImageCropModal = ({
    isOpen,
    onClose,
    imageSrc,
    onCropComplete,
    aspectRatio = 1,
    title = 'Crop Image',
    cropShape = 'rect'
}: ImageCropModalProps) => {
    const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);

    const onCropChange = useCallback((location: Point) => {
        setCrop(location);
    }, []);

    const onZoomChange = useCallback((newZoom: number) => {
        setZoom(newZoom);
    }, []);

    const onCropCompleteHandler = useCallback((_: Area, croppedAreaPixels: Area) => {
        setCroppedAreaPixels(croppedAreaPixels);
    }, []);

    const handleSave = useCallback(async () => {
        if (!croppedAreaPixels) return;

        setIsProcessing(true);
        try {
            const croppedBlob = await getCroppedImg(imageSrc, croppedAreaPixels);
            if (croppedBlob) {
                onCropComplete(croppedBlob);
            }
        } catch (error) {
            console.error('Error cropping image:', error);
        } finally {
            setIsProcessing(false);
        }
    }, [imageSrc, croppedAreaPixels, onCropComplete]);

    const handleReset = useCallback(() => {
        setCrop({ x: 0, y: 0 });
        setZoom(1);
    }, []);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/80"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative z-10 w-[95vw] max-w-2xl bg-[#1A1A1A] rounded-2xl border border-neutral-800 shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-blue-500/10">
                            <Crop className="w-5 h-5 text-blue-500" />
                        </div>
                        <h3 className="text-lg font-bold text-white">{title}</h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-lg hover:bg-white/5 transition-colors"
                    >
                        <X className="w-5 h-5 text-neutral-400" />
                    </button>
                </div>

                {/* Cropper Area */}
                <div className="relative h-[50vh] bg-neutral-900">
                    <Cropper
                        image={imageSrc}
                        crop={crop}
                        zoom={zoom}
                        aspect={aspectRatio}
                        cropShape={cropShape}
                        showGrid={true}
                        onCropChange={onCropChange}
                        onZoomChange={onZoomChange}
                        onCropComplete={onCropCompleteHandler}
                        classes={{
                            containerClassName: 'rounded-none',
                            cropAreaClassName: cropShape === 'round' ? 'rounded-full' : 'rounded-lg'
                        }}
                    />
                </div>

                {/* Controls */}
                <div className="px-6 py-4 border-t border-neutral-800 space-y-4">
                    {/* Zoom Slider */}
                    <div className="flex items-center gap-4">
                        <ZoomOut className="w-4 h-4 text-neutral-500" />
                        <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.1}
                            value={zoom}
                            onChange={(e) => setZoom(Number(e.target.value))}
                            className="flex-1 h-2 bg-neutral-800 rounded-full appearance-none cursor-pointer
                                [&::-webkit-slider-thumb]:appearance-none
                                [&::-webkit-slider-thumb]:w-4
                                [&::-webkit-slider-thumb]:h-4
                                [&::-webkit-slider-thumb]:rounded-full
                                [&::-webkit-slider-thumb]:bg-blue-500
                                [&::-webkit-slider-thumb]:cursor-pointer
                                [&::-webkit-slider-thumb]:shadow-lg"
                        />
                        <ZoomIn className="w-4 h-4 text-neutral-500" />
                        <button
                            onClick={handleReset}
                            className="p-2 rounded-lg hover:bg-white/5 transition-colors"
                            title="Reset"
                        >
                            <RotateCcw className="w-4 h-4 text-neutral-400" />
                        </button>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-end gap-3">
                        <button
                            onClick={onClose}
                            disabled={isProcessing}
                            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-neutral-400 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={isProcessing}
                            className={cn(
                                "px-6 py-2.5 rounded-xl text-sm font-bold text-white transition-all",
                                "bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed",
                                "flex items-center gap-2"
                            )}
                        >
                            {isProcessing ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Processing...
                                </>
                            ) : (
                                <>
                                    <Crop className="w-4 h-4" />
                                    Apply Crop
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ImageCropModal;
