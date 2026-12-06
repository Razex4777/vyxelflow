import { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Shield, UserX, Search, Trash2, Plus } from 'lucide-react';
import { Card, Input, Button, Dialog, DialogHeader, DialogContent, DialogFooter, Textarea } from '../../../../../../global/components/ui';
import { cn } from '../../../../../../utils/cn';
import CrystalLoader from '../../../../../../global/components/ui/CrystalLoader';
import { blacklistedUsersService } from '../../../../../../supabase';
import type { AISettingsContextType, BlacklistedUser } from '../../../../../../supabase/types';
import { motion, AnimatePresence } from 'framer-motion';

const SafetySettings = () => {
    const { settings } = useOutletContext<AISettingsContextType>();

    // Blacklist state
    const [blacklistedUsers, setBlacklistedUsers] = useState<BlacklistedUser[]>([]);
    const [loadingBlacklist, setLoadingBlacklist] = useState(false);
    const [showAddDialog, setShowAddDialog] = useState(false);
    const [newUserPsid, setNewUserPsid] = useState('');
    const [newUserReason, setNewUserReason] = useState('');
    const [addingUser, setAddingUser] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);



    // Fetch blacklisted users when page changes
    const fetchBlacklistedUsers = useCallback(async () => {
        if (!settings?.page_id) return;
        setLoadingBlacklist(true);
        try {
            const data = await blacklistedUsersService.getBlacklistedUsers(settings.page_id);
            setBlacklistedUsers(data);
        } catch (err) {
            console.error('Failed to fetch blacklisted users:', err);
        } finally {
            setLoadingBlacklist(false);
        }
    }, [settings?.page_id]);

    useEffect(() => {
        fetchBlacklistedUsers();
    }, [fetchBlacklistedUsers]);

    const addBlacklistedUser = async () => {
        if (!settings?.page_id || !newUserPsid.trim()) return;
        setAddingUser(true);
        try {
            await blacklistedUsersService.blacklistUser({
                page_id: settings.page_id,
                user_psid: newUserPsid.trim(),
                reason: newUserReason.trim() || null
            });
            setNewUserPsid('');
            setNewUserReason('');
            setShowAddDialog(false);
            fetchBlacklistedUsers();
        } catch (err: any) {
            console.error('Failed to add blacklisted user:', err);
            // In a real app, use toast here
            alert(err.code === '23505' ? 'This user is already blacklisted.' : 'Failed to add user to blacklist.');
        } finally {
            setAddingUser(false);
        }
    };

    const removeBlacklistedUser = async (userPsid: string) => {
        if (!settings?.page_id) return;
        try {
            await blacklistedUsersService.unblacklistUser(settings.page_id, userPsid);
            setBlacklistedUsers(prev => prev.filter(u => u.user_psid !== userPsid));
            setDeleteConfirm(null);
        } catch (err) {
            console.error('Failed to remove blacklisted user:', err);
            alert('Failed to remove user from blacklist.');
        }
    };

    const filteredUsers = blacklistedUsers.filter(user =>
        user.user_psid.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (user.reason?.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const containerVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
    };

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6 max-w-7xl mx-auto pb-12"
        >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 dark:border-white/5 pb-6">
                <div>
                    <h2 className={cn("text-3xl font-bold tracking-tight", "text-white")}>
                        Access Control
                    </h2>
                    <p className={cn("mt-1 text-base", "text-neutral-400")}>
                        Manage blocked PSIDs and manual user restrictions.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* Right Column: Blacklist Management */}
                <div className="lg:col-span-12 xl:col-span-12 space-y-6">
                    <Card className={cn(
                        "h-full overflow-hidden flex flex-col",
                        "bg-[#1A1A1A] border-neutral-800"
                    )}>
                        <div className="p-6 border-b border-neutral-200 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <div className={cn("p-2 rounded-lg", "bg-white/[0.08] text-red-500")}>
                                    <UserX className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className={cn("font-bold text-lg", "text-white")}>Blacklisted Users</h3>
                                    <p className={cn("text-xs", "text-neutral-400")}>
                                        Manage blocked PSIDs and restricted accounts.
                                    </p>
                                </div>
                            </div>
                            <Button onClick={() => setShowAddDialog(true)} size="sm" className="bg-red-500 hover:bg-red-600 text-white border-0">
                                <Plus className="w-4 h-4 mr-2" />
                                Add User
                            </Button>
                        </div>

                        <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-white/5">
                            <div className="relative flex-1 max-w-sm">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-500" />
                                <Input
                                    placeholder="Search PSID..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className={cn(
                                        "h-9 pl-9 text-xs border-0 ring-1 ring-white/10 transition-all",
                                        "bg-white/[0.03] focus:bg-white/[0.06] text-white"
                                    )}
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-600">
                                    {filteredUsers.length} Users Locked
                                </span>
                            </div>
                        </div>


                        <div className="flex-1 overflow-y-auto min-h-[400px]">
                            {loadingBlacklist ? (
                                <div className="flex items-center justify-center py-20">
                                    <CrystalLoader size={100} />
                                </div>
                            ) : filteredUsers.length > 0 ? (
                                <table className="w-full text-left text-sm">
                                    <thead className={cn(
                                        "text-xs uppercase font-medium border-b sticky top-0 z-10",
                                        "bg-neutral-900 border-white/5 text-neutral-500"
                                    )}>
                                        <tr>
                                            <th className="px-6 py-3 font-semibold w-full">User Identifier</th>
                                            <th className="px-6 py-3 font-semibold whitespace-nowrap hidden sm:table-cell">Details</th>
                                            <th className="px-6 py-3 font-semibold text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-200 dark:divide-white/5">
                                        <AnimatePresence>
                                            {filteredUsers.map((user) => (
                                                <motion.tr
                                                    key={user.id}
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: 'auto' }}
                                                    exit={{ opacity: 0, height: 0 }}
                                                    className={cn(
                                                        "group transition-colors",
                                                        "hover:bg-white/[0.02]"
                                                    )}
                                                >
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 shrink-0">
                                                                <UserX className="w-4 h-4" />
                                                            </div>
                                                            <div>
                                                                <div className={cn("font-mono text-sm font-medium", "text-neutral-300")}>
                                                                    {user.user_psid}
                                                                </div>
                                                                <div className="text-xs text-neutral-500 sm:hidden mt-0.5 max-w-[150px] truncate">
                                                                    {user.reason || "No reason specified"}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 hidden sm:table-cell align-middle">
                                                        <div className="space-y-1">
                                                            <p className={cn("text-xs truncate max-w-[200px]", "text-neutral-400")}>
                                                                {user.reason || "No reason specified"}
                                                            </p>
                                                            <p className="text-[10px] text-neutral-500">
                                                                {new Date(user.created_at).toLocaleDateString()}
                                                            </p>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right align-middle">
                                                        {deleteConfirm === user.id ? (
                                                            <div className="flex items-center justify-end gap-2">
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() => setDeleteConfirm(null)}
                                                                    className="h-7 text-xs px-2"
                                                                >
                                                                    Cancel
                                                                </Button>
                                                                <Button
                                                                    variant="danger"
                                                                    size="sm"
                                                                    onClick={() => removeBlacklistedUser(user.user_psid)}
                                                                    className="h-7 text-xs px-2"
                                                                >
                                                                    Unblock
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <Button
                                                                size="icon"
                                                                variant="ghost"
                                                                onClick={() => setDeleteConfirm(user.id)}
                                                                className="h-8 w-8 text-neutral-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </Button>
                                                        )}
                                                    </td>
                                                </motion.tr>
                                            ))}
                                        </AnimatePresence>
                                    </tbody>
                                </table>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full py-20 text-center space-y-4">
                                    <div className={cn(
                                        "p-4 rounded-full",
                                        "bg-neutral-900 text-neutral-600"
                                    )}>
                                        <Shield className="w-8 h-8 opacity-50" />
                                    </div>
                                    <div>
                                        <p className={cn("font-medium", "text-neutral-300")}>
                                            No Blocked Users
                                        </p>
                                        <p className="text-sm text-neutral-500 mt-1 max-w-xs mx-auto">
                                            {searchQuery ? "No users found matching your search." : "Your blacklist is empty. Spammers will appear here."}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </Card>
                </div>
            </div>

            {/* Add User Dialog */}
            <Dialog open={showAddDialog} onClose={() => setShowAddDialog(false)}>
                <DialogHeader onClose={() => setShowAddDialog(false)}>
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-red-500/10">
                            <UserX className="w-5 h-5 text-red-500" />
                        </div>
                        <div>
                            <h3 className="font-bold text-lg">Block User</h3>
                            <p className="text-sm text-neutral-500">Prevent this user from interacting with the bot.</p>
                        </div>
                    </div>
                </DialogHeader>
                <DialogContent className="space-y-4 pt-4">
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium">User PSID <span className="text-red-500">*</span></label>
                        <Input
                            placeholder="e.g. 123456789"
                            value={newUserPsid}
                            onChange={(e) => setNewUserPsid(e.target.value)}
                            className="bg-transparent"
                        />
                        <p className="text-[10px] text-neutral-500">The unique Page Scoped ID from Facebook/Instagram.</p>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium">Reason (Optional)</label>
                        <Textarea
                            placeholder="Why is this user being blocked?"
                            value={newUserReason}
                            onChange={(e) => setNewUserReason(e.target.value)}
                            className="bg-transparent resize-none"
                            rows={3}
                        />
                    </div>
                </DialogContent>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setShowAddDialog(false)} disabled={addingUser}>Cancel</Button>
                    <Button
                        onClick={addBlacklistedUser}
                        disabled={!newUserPsid.trim() || addingUser}
                        className="bg-red-500 hover:bg-red-600 text-white border-0"
                    >
                        {addingUser ? 'Blocking...' : 'Confirm Block'}
                    </Button>
                </DialogFooter>
            </Dialog>
        </motion.div>
    );
};

export default SafetySettings;
