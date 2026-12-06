import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings as SettingsIcon } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { supabase } from '../../../../supabase';
import { UnsavedChangesProvider, useUnsavedChanges, UnsavedChangesBanner } from '../../../../global';
import type { Profile } from '../../../../supabase/types';
import ProfileTab from './profile/ProfileTab';
import SecurityTab from './security/SecurityTab';
import PrivacyTab from './privacy/PrivacyTab';
import NotificationTab from './notifications/NotificationTab';
import BillingTab from './billing/BillingTab';

type SettingsTab = 'profile' | 'security' | 'privacy' | 'notifications' | 'billing';

const SETTINGS_TABS: { id: SettingsTab; label: string; path: string }[] = [
    { id: 'profile', label: 'Profile', path: '/dashboard/settings/profile' },
    { id: 'security', label: 'Security', path: '/dashboard/settings/security' },
    { id: 'notifications', label: 'Notifications', path: '/dashboard/settings/notifications' },
    { id: 'privacy', label: 'Privacy', path: '/dashboard/settings/privacy' },
    { id: 'billing', label: 'Billing', path: '/dashboard/settings/billing' },
];

/** Derive active tab from current URL pathname */
function getActiveTab(pathname: string): SettingsTab {
    const segment = pathname.split('/').pop();
    const match = SETTINGS_TABS.find(t => t.id === segment);
    return match ? match.id : 'profile';
}

const SettingsContent = () => {
    const location = useLocation();
    const activeTab = getActiveTab(location.pathname);

    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);

    const { isDirty, isWarning, isSaving, onSave, onReset, checkNavigation } = useUnsavedChanges();

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    setLoading(false);
                    return;
                }

                const { data, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single();

                if (error) throw error;
                setProfile(data);
            } catch (error) {
                console.error('Error fetching profile:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, []);

    /** Guard navigation with unsaved-changes check */
    const handleTabClick = (e: React.MouseEvent, tab: typeof SETTINGS_TABS[number]) => {
        if (tab.id === activeTab) {
            e.preventDefault();
            return;
        }
        if (!checkNavigation()) {
            e.preventDefault();
        }
    };

    return (
        <div className="w-full max-w-[1600px] mx-auto space-y-8 p-4 sm:p-6 lg:p-8 pb-8 sm:pb-16 lg:pb-24">
            {/* Header */}
            <div className="flex flex-col items-start text-left mb-12">
                <div className="p-3 bg-indigo-500/10 rounded-2xl mb-4 shadow-[0_0_30px_rgba(99,102,241,0.05)] border border-indigo-500/10">
                    <SettingsIcon className="w-8 h-8 text-indigo-400" />
                </div>
                <h1 className={cn("text-4xl sm:text-5xl font-black tracking-tight font-orbitron", "text-white")}>
                    Settings
                </h1>
                <p className={cn("text-sm mt-3 font-medium max-w-2xl leading-relaxed", "text-neutral-500")}>
                    Manage your account settings, preferences, billing, and security configurations.
                </p>
            </div>

            <div className="space-y-8">
                {/* Horizontal Tab Navigation — Route-based */}
                <div className="w-full overflow-x-auto hide-scrollbar pb-2">
                    <div className="inline-flex w-full sm:w-auto items-center p-1.5 bg-[#1a1b23] rounded-2xl border border-white/5 shadow-2xl shadow-black/20">
                        {SETTINGS_TABS.map((tab) => {
                            const isActive = activeTab === tab.id;
                            return (
                                <Link
                                    key={tab.id}
                                    to={tab.path}
                                    onClick={(e) => handleTabClick(e, tab)}
                                    className={cn(
                                        "flex-1 sm:flex-none flex items-center justify-center sm:justify-start gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 relative",
                                        isActive
                                            ? "text-white bg-white/10 shadow-lg shadow-black/20 border border-white/10"
                                            : "text-neutral-500 hover:text-neutral-300 hover:bg-white/5 border border-transparent"
                                    )}
                                >
                                    {tab.label}
                                </Link>
                            );
                        })}
                    </div>
                </div>

                {/* Content Area */}
                <div className="w-full max-w-6xl">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={activeTab}
                            initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                            exit={{ opacity: 0, scale: 0.98, filter: 'blur(4px)' }}
                            transition={{ duration: 0.3, type: 'spring', stiffness: 300, damping: 25, filter: { type: 'tween', duration: 0.3 } }}
                            className="min-w-0"
                        >
                            {activeTab === 'profile' && <ProfileTab profile={profile} setProfile={setProfile} loading={loading} />}
                            {activeTab === 'security' && <SecurityTab />}
                            {activeTab === 'privacy' && <PrivacyTab />}
                            {activeTab === 'notifications' && <NotificationTab />}
                            {activeTab === 'billing' && <BillingTab />}
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>

            {/* Unsaved Changes Banner */}
            <UnsavedChangesBanner
                isOpen={isDirty}
                onSave={onSave || (() => { })}
                onReset={onReset || (() => { })}
                isSaving={isSaving}
                isWarning={isWarning}
            />
        </div>
    );
};

const Settings = () => (
    <UnsavedChangesProvider>
        <SettingsContent />
    </UnsavedChangesProvider>
);

export default Settings;
