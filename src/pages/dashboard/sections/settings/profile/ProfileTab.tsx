import { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, User, Phone, Mail, ImageIcon } from 'lucide-react';
import { supabase, getAvatarUrl, getCloudflareProxiedUrl } from '../../../../../supabase';
import { cn } from '../../../../../utils/cn';
import { Card, CardContent } from '../../../../../global/components/ui';
import { ImageCropModal } from '../../../../../global/components/ui/ImageCropModal';
import { useUnsavedChanges } from '../../../../../global/contexts/UnsavedChangesContext';
import type { Profile } from '../../../../../supabase/types';
import { useToast } from '../../../../../global/contexts/ToastContext';

interface ProfileTabProps {
    profile: Profile | null;
    setProfile: (profile: Profile) => void;
    loading: boolean;
}

interface FormData {
    full_name: string;
    phone: string;
}

interface PendingImage {
    type: 'avatar' | 'banner';
    blob: Blob;
    previewUrl: string;
}

const ProfileTab = ({ profile, setProfile, loading }: ProfileTabProps) => {
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();
    const { success: toastSuccess, error: toastError } = useToast();

    // Form state
    const [formData, setFormData] = useState<FormData>({
        full_name: '',
        phone: '',
    });
    const [originalData, setOriginalData] = useState<FormData>({
        full_name: '',
        phone: '',
    });

    // Image crop state
    const [cropModalOpen, setCropModalOpen] = useState(false);
    const [cropImageSrc, setCropImageSrc] = useState<string>('');
    const [cropType, setCropType] = useState<'avatar' | 'banner'>('avatar');

    // Pending images (not yet saved)
    const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [bannerPreview, setBannerPreview] = useState<string | null>(null);

    // Saving state
    const [isSaving, setIsSaving] = useState(false);

    // File input refs
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const bannerInputRef = useRef<HTMLInputElement>(null);

    // Initialize form data from profile
    useEffect(() => {
        if (profile) {
            const data = {
                full_name: profile.full_name || '',
                phone: profile.phone || '',
            };
            setFormData(data);
            setOriginalData(data);
        }
    }, [profile]);

    // Check if form has changes
    const hasFormChanges = useCallback(() => {
        return (
            formData.full_name !== originalData.full_name ||
            formData.phone !== originalData.phone ||
            pendingImages.length > 0
        );
    }, [formData, originalData, pendingImages]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleReset = useCallback(() => {
        setFormData(originalData);
        // Clear pending images
        pendingImages.forEach(img => URL.revokeObjectURL(img.previewUrl));
        setPendingImages([]);
        setAvatarPreview(null);
        setBannerPreview(null);
    }, [originalData, pendingImages]);

    const handleSave = useCallback(async () => {
        if (!profile) return;

        setIsSaving(true);
        try {
            let avatarPath = profile.avatar_url;
            let bannerPath = profile.banner_url;

            // Upload pending images
            for (const pending of pendingImages) {
                const fileExt = 'jpg';
                const fileName = `${profile.id}/${pending.type}.${fileExt}`;
                const file = new File([pending.blob], `${pending.type}.${fileExt}`, { type: 'image/jpeg' });

                const bucket = pending.type === 'avatar' ? 'avatars' : 'banners';

                const { error: uploadError } = await supabase.storage
                    .from(bucket)
                    .upload(fileName, file, { upsert: true });

                if (uploadError) {
                    console.error(`Error uploading ${pending.type}:`, uploadError);
                    throw uploadError;
                }

                if (pending.type === 'avatar') {
                    avatarPath = fileName;
                } else {
                    bannerPath = fileName;
                }
            }

            // Update profile
            const updates = {
                id: profile.id,
                full_name: formData.full_name || null,
                phone: formData.phone || null,
                avatar_url: avatarPath,
                banner_url: bannerPath,
                updated_at: new Date().toISOString(),
            };

            const { error } = await supabase.from('profiles').upsert(updates as any);
            if (error) throw error;

            // Update local state
            const updatedProfile = { ...profile, ...updates };
            setProfile(updatedProfile);

            // Update original data to match saved
            setOriginalData({
                full_name: formData.full_name,
                phone: formData.phone,
            });

            // Clear pending images
            pendingImages.forEach(img => URL.revokeObjectURL(img.previewUrl));
            setPendingImages([]);
            setAvatarPreview(null);
            setBannerPreview(null);

            // Clear unsaved changes
            clearAll();

            toastSuccess('Profile updated successfully');
        } catch (error) {
            console.error('Error updating profile:', error);
            toastError('Failed to update profile');
        } finally {
            setIsSaving(false);
        }
    }, [profile, formData, pendingImages, setProfile, clearAll]);

    // Update unsaved changes context
    useEffect(() => {
        const isDirty = hasFormChanges();

        setUnsavedChanges({
            isDirty,
            isSaving,
            onSave: isDirty ? handleSave : null,
            onReset: isDirty ? handleReset : null,
        });
    }, [hasFormChanges, isSaving, handleSave, handleReset, setUnsavedChanges]);

    // Handle file selection for cropping
    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'banner') => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            toastError('Please select an image file');
            return;
        }

        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            toastError('Image must be less than 5MB');
            return;
        }

        // Create preview URL and open crop modal
        const url = URL.createObjectURL(file);
        setCropImageSrc(url);
        setCropType(type);
        setCropModalOpen(true);

        // Reset input
        e.target.value = '';
    };

    // Handle crop complete
    const handleCropComplete = (blob: Blob) => {
        const previewUrl = URL.createObjectURL(blob);

        // Remove existing pending image of same type
        setPendingImages(prev => {
            const existing = prev.find(p => p.type === cropType);
            if (existing) {
                URL.revokeObjectURL(existing.previewUrl);
            }
            return [...prev.filter(p => p.type !== cropType), { type: cropType, blob, previewUrl }];
        });

        // Update preview
        if (cropType === 'avatar') {
            setAvatarPreview(previewUrl);
        } else {
            setBannerPreview(previewUrl);
        }

        // Cleanup crop image src
        URL.revokeObjectURL(cropImageSrc);
        setCropModalOpen(false);
    };

    // Get display URLs
    const getAvatarDisplayUrl = () => {
        if (avatarPreview) return avatarPreview;
        if (profile?.avatar_url) {
            // Check if it's a full URL (from Google) or a storage path
            if (profile.avatar_url.startsWith('http')) {
                return profile.avatar_url;
            }
            return getAvatarUrl(profile.avatar_url) || '';
        }
        return '';
    };

    const getBannerDisplayUrl = () => {
        if (bannerPreview) return bannerPreview;
        if (profile?.banner_url) {
            if (profile.banner_url.startsWith('http')) {
                return profile.banner_url;
            }
            // Get banner URL from storage
            const { data } = supabase.storage.from('banners').getPublicUrl(profile.banner_url);
            return getCloudflareProxiedUrl(data?.publicUrl || null) || '';
        }
        return '';
    };

    if (loading) {
        return (
            <div className="flex flex-col gap-6">
                <div className="h-[210px] sm:h-[240px] bg-[#141416] rounded-xl border border-white/[0.04] overflow-hidden shadow-sm animate-pulse">
                    <div className="h-32 sm:h-40 bg-white/5 w-full" />
                    <div className="flex justify-between items-end px-4 sm:px-8 pb-4 relative -top-6">
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/5 border-4 border-[#141416] shrink-0" />
                        <div className="w-32 h-9 bg-white/5 rounded-lg shrink-0" />
                    </div>
                </div>
                <div className="h-96 md:h-auto bg-[#141416] rounded-xl border border-white/[0.04] p-6 md:p-8 shadow-sm animate-pulse flex-1">
                    <div className="w-32 h-6 bg-white/5 rounded-md mb-8" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="flex flex-col gap-2 relative">
                            <div className="w-24 h-4 bg-white/5 rounded-md ml-11" />
                            <div className="h-12 bg-white/5 rounded-lg w-full" />
                        </div>
                        <div className="flex flex-col gap-2 relative">
                            <div className="w-24 h-4 bg-white/5 rounded-md ml-11" />
                            <div className="h-12 bg-white/5 rounded-lg w-full" />
                        </div>
                        <div className="flex flex-col gap-2 relative md:col-span-2">
                            <div className="w-24 h-4 bg-white/5 rounded-md ml-11" />
                            <div className="h-12 bg-white/5 rounded-lg w-full" />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const avatarUrl = getAvatarDisplayUrl();
    const bannerUrl = getBannerDisplayUrl();

    return (
        <div className="space-y-6">
            {/* Identity Card */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm overflow-hidden">
                {/* Banner */}
                <div className="h-32 sm:h-40 relative group">
                    {bannerUrl ? (
                        <img
                            src={bannerUrl}
                            alt="Profile banner"
                            className="w-full h-full object-cover"
                        />
                    ) : (
                        <div className="w-full h-full bg-gradient-to-r from-blue-900/20 to-purple-900/20 border-b border-white/5">
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.1),transparent_70%)]" />
                        </div>
                    )}

                    {/* Banner upload button */}
                    <button
                        onClick={() => bannerInputRef.current?.click()}
                        className={cn(
                            "absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity",
                            "opacity-0 group-hover:opacity-100"
                        )}
                    >
                        <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#202128] text-white text-sm font-medium">
                            <ImageIcon className="w-4 h-4" />
                            Change Banner
                        </div>
                    </button>
                    <input
                        ref={bannerInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, 'banner')}
                    />
                </div>

                <CardContent className="relative px-6 pb-6 mt-[-40px]">
                    <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 text-center sm:text-left">
                        {/* Avatar */}
                        <div className="relative group shrink-0">
                            <div className="w-24 h-24 rounded-2xl bg-neutral-900 border-4 border-[#141416] shadow-xl flex items-center justify-center overflow-hidden">
                                {avatarUrl ? (
                                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                                ) : (
                                    <User className="w-10 h-10 text-neutral-600" />
                                )}
                            </div>
                            <button
                                onClick={() => avatarInputRef.current?.click()}
                                className="absolute -bottom-2 -right-2 p-2 rounded-lg bg-blue-600 text-white shadow-lg hover:bg-blue-500 transition-colors"
                            >
                                <Camera className="w-4 h-4" />
                            </button>
                            <input
                                ref={avatarInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleFileSelect(e, 'avatar')}
                            />
                        </div>

                        <div className="flex-1 pb-1">
                            <h2 className="text-base sm:text-xl font-bold text-white mb-1">{profile?.full_name || 'Anonymous User'}</h2>
                            <p className="text-sm text-neutral-500 flex items-center gap-2 justify-center sm:justify-start flex-wrap">
                                <span className={cn(
                                    "px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider",
                                    profile?.user_type === 'admin' ? "bg-amber-500/10 text-amber-500" : "bg-blue-500/10 text-blue-500"
                                )}>
                                    {profile?.user_type || 'NORMAL'}
                                </span>
                                <span className="hidden sm:inline">•</span>
                                <span className="truncate max-w-[200px]">{profile?.email}</span>
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Personal Information */}
            <Card className="bg-[#141416] border border-white/[0.04] shadow-sm">
                <CardContent className="p-4 sm:p-6 md:p-8 space-y-6">
                    <h3 className="text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                        <User className="w-5 h-5 text-blue-500" />
                        Personal Information
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Full Name</label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                                <input
                                    type="text"
                                    name="full_name"
                                    value={formData.full_name}
                                    onChange={handleChange}
                                    className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none transition-all"
                                    placeholder="Enter your full name"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Email Address</label>
                            <div className="relative opacity-50 cursor-not-allowed">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                                <input
                                    type="email"
                                    value={profile?.email || ''}
                                    readOnly
                                    className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white outline-none cursor-not-allowed"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Phone Number</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                                <input
                                    type="tel"
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    className="w-full bg-[#1c1c1f] border border-white/[0.04] rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none transition-all"
                                    placeholder="+1 (555) 000-0000"
                                />
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Image Crop Modal */}
            <ImageCropModal
                isOpen={cropModalOpen}
                onClose={() => {
                    URL.revokeObjectURL(cropImageSrc);
                    setCropModalOpen(false);
                }}
                imageSrc={cropImageSrc}
                onCropComplete={handleCropComplete}
                aspectRatio={cropType === 'avatar' ? 1 : 3}
                cropShape={cropType === 'avatar' ? 'round' : 'rect'}
                title={cropType === 'avatar' ? 'Crop Avatar' : 'Crop Banner'}
            />
        </div>
    );
};

export default ProfileTab;
