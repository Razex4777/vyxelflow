/**
 * SafetyPanel — self-contained access-control panel for the Owner Inbox.
 * Mirrors the blacklist management from AI Brain > Safety but in a compact,
 * split-panel layout. Self-contained: gets pageId from usePage() (no outlet context).
 *
 * Razex Xelite — solid backgrounds, #ef4444 accent, Orbitron title, no glassmorphism.
 */

import { useState, useEffect, useCallback } from 'react';
import {
    Shield, UserX, Search, Trash2, Plus, Loader2, X,
} from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useToast } from '@/global/contexts/ToastContext';
import { blacklistedUsersService } from '@/supabase';
import type { BlacklistedUser } from '@/supabase/types';
import { cn } from '@/utils/cn';

const ACCENT = '#ef4444';

export function SafetyPanel({ onCountChange }: { onCountChange?: () => void }) {
    const { selectedPageId } = usePage();
    const { success: toastSuccess, error: toastError } = useToast();

    const [blacklistedUsers, setBlacklistedUsers] = useState<BlacklistedUser[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showAddDialog, setShowAddDialog] = useState(false);
    const [newUserPsid, setNewUserPsid] = useState('');
    const [newUserReason, setNewUserReason] = useState('');
    const [addingUser, setAddingUser] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

    const fetchBlacklistedUsers = useCallback(async () => {
        if (!selectedPageId) return;
        setLoading(true);
        try {
            const data = await blacklistedUsersService.getBlacklistedUsers(selectedPageId);
            setBlacklistedUsers(data);
        } catch (err) {
            console.error('[SafetyPanel] Failed to fetch blacklisted users:', err);
        } finally {
            setLoading(false);
        }
    }, [selectedPageId]);

    useEffect(() => {
        fetchBlacklistedUsers();
    }, [fetchBlacklistedUsers]);

    const addBlacklistedUser = async () => {
        if (!selectedPageId || !newUserPsid.trim()) return;
        setAddingUser(true);
        try {
            await blacklistedUsersService.blacklistUser({
                page_id: selectedPageId,
                user_psid: newUserPsid.trim(),
                reason: newUserReason.trim() || null,
            });
            toastSuccess('User blocked successfully');
            setNewUserPsid('');
            setNewUserReason('');
            setShowAddDialog(false);
            fetchBlacklistedUsers();
            onCountChange?.();
        } catch (err: any) {
            console.error('[SafetyPanel] Failed to add blacklisted user:', err);
            toastError(err?.code === '23505' ? 'This user is already blacklisted.' : 'Failed to block user.');
        } finally {
            setAddingUser(false);
        }
    };

    const removeBlacklistedUser = async (userPsid: string) => {
        if (!selectedPageId) return;
        try {
            await blacklistedUsersService.unblacklistUser(selectedPageId, userPsid);
            setBlacklistedUsers(prev => prev.filter(u => u.user_psid !== userPsid));
            setDeleteConfirm(null);
            toastSuccess('User unblocked');
            onCountChange?.();
        } catch (err) {
            console.error('[SafetyPanel] Failed to remove blacklisted user:', err);
            toastError('Failed to unblock user.');
        }
    };

    const filteredUsers = blacklistedUsers.filter(user =>
        user.user_psid.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (user.reason?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false),
    );

    return (
        <div className="flex flex-col h-full overflow-y-auto">
            {/* ── Section title ── */}
            <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-red-500/10 text-red-400 shrink-0">
                        <Shield className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-neutral-100 font-orbitron">Access Control</h2>
                        <p className="text-[11px] text-neutral-500">Manage blocked PSIDs and restricted accounts.</p>
                    </div>
                </div>
                <button
                    onClick={() => setShowAddDialog(true)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-600 text-white transition-colors shrink-0"
                >
                    <Plus className="w-3.5 h-3.5" />
                    Block User
                </button>
            </div>

            {/* ── Search bar ── */}
            <div className="px-5 pb-3">
                <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-600" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Search PSID or reason..."
                        className="w-full rounded-lg bg-[#141416] border border-white/[0.05] pl-8 pr-3 py-1.5 text-[12px] text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-white/15 transition-colors"
                    />
                </div>
                <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-neutral-600">
                        {filteredUsers.length} User{filteredUsers.length !== 1 ? 's' : ''} Locked
                    </span>
                </div>
            </div>

            {/* ── Blacklist table ── */}
            <div className="flex-1 overflow-y-auto px-5 pb-5">
                {loading ? (
                    <div className="flex items-center justify-center py-16 text-neutral-500">
                        <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                ) : filteredUsers.length > 0 ? (
                    <div className="rounded-xl border border-white/[0.06] overflow-hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="text-[10px] uppercase font-bold border-b border-white/[0.06] sticky top-0 z-10 bg-[#141416] text-neutral-500">
                                <tr>
                                    <th className="px-4 py-2.5 w-full">User Identifier</th>
                                    <th className="px-4 py-2.5 whitespace-nowrap hidden sm:table-cell">Details</th>
                                    <th className="px-4 py-2.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.04]">
                                {filteredUsers.map(user => (
                                    <tr key={user.id} className="group hover:bg-white/[0.02] transition-colors">
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-7 h-7 rounded-full bg-red-500/10 flex items-center justify-center text-red-400 shrink-0">
                                                    <UserX className="w-3.5 h-3.5" />
                                                </div>
                                                <div>
                                                    <div className="font-mono text-[12px] font-medium text-neutral-300">
                                                        {user.user_psid}
                                                    </div>
                                                    <div className="text-[10px] text-neutral-500 sm:hidden mt-0.5 max-w-[150px] truncate">
                                                        {user.reason || 'No reason specified'}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 hidden sm:table-cell align-middle">
                                            <div className="space-y-0.5">
                                                <p className="text-[11px] text-neutral-400 truncate max-w-[200px]">
                                                    {user.reason || 'No reason specified'}
                                                </p>
                                                <p className="text-[9px] text-neutral-600">
                                                    {new Date(user.created_at).toLocaleDateString()}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right align-middle">
                                            {deleteConfirm === user.id ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        onClick={() => setDeleteConfirm(null)}
                                                        className="text-[10px] font-bold text-neutral-500 hover:text-neutral-300 px-2 py-1 rounded transition-colors"
                                                    >
                                                        Cancel
                                                    </button>
                                                    <button
                                                        onClick={() => removeBlacklistedUser(user.user_psid)}
                                                        className="text-[10px] font-bold text-white bg-red-500 hover:bg-red-600 px-2 py-1 rounded transition-colors"
                                                    >
                                                        Unblock
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={() => setDeleteConfirm(user.id)}
                                                    className="w-7 h-7 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition-colors grid place-items-center"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full py-16 text-center">
                        <div className="p-3.5 rounded-2xl bg-[#141416] border border-white/[0.06] text-neutral-600 mb-3">
                            <Shield className="w-7 h-7 opacity-50" />
                        </div>
                        <p className="text-[13px] font-semibold text-neutral-300">No Blocked Users</p>
                        <p className="text-[11px] text-neutral-500 mt-1 max-w-[220px]">
                            {searchQuery
                                ? 'No users found matching your search.'
                                : 'Your blacklist is empty. Spammers will appear here.'}
                        </p>
                    </div>
                )}
            </div>

            {/* ── Add User Dialog ── */}
            {showAddDialog && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => !addingUser && setShowAddDialog(false)}
                >
                    <div
                        className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#1a1b23] shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Dialog header */}
                        <div className="flex items-center justify-between gap-3 p-5 border-b border-white/[0.06]">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-red-500/10 text-red-400">
                                    <UserX className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-neutral-100">Block User</h3>
                                    <p className="text-[11px] text-neutral-500">Prevent this user from interacting with the bot.</p>
                                </div>
                            </div>
                            <button
                                onClick={() => !addingUser && setShowAddDialog(false)}
                                className="w-7 h-7 rounded-lg text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.05] transition-colors grid place-items-center"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Dialog content */}
                        <div className="p-5 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[12px] font-bold text-neutral-300">
                                    User PSID <span className="text-red-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. 123456789"
                                    value={newUserPsid}
                                    onChange={e => setNewUserPsid(e.target.value)}
                                    className="w-full rounded-lg bg-[#141416] border border-white/[0.06] px-3 py-2 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-red-400/40 transition-colors"
                                />
                                <p className="text-[10px] text-neutral-600">The unique Page Scoped ID from Facebook/Instagram.</p>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[12px] font-bold text-neutral-300">Reason (Optional)</label>
                                <textarea
                                    placeholder="Why is this user being blocked?"
                                    value={newUserReason}
                                    onChange={e => setNewUserReason(e.target.value)}
                                    rows={3}
                                    className="w-full resize-none rounded-lg bg-[#141416] border border-white/[0.06] px-3 py-2 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-red-400/40 transition-colors"
                                />
                            </div>
                        </div>

                        {/* Dialog footer */}
                        <div className="flex items-center justify-end gap-2 p-5 border-t border-white/[0.06]">
                            <button
                                onClick={() => !addingUser && setShowAddDialog(false)}
                                disabled={addingUser}
                                className="px-3 py-2 rounded-lg text-[12px] font-bold text-neutral-400 bg-white/[0.04] hover:bg-white/[0.08] transition-colors disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={addBlacklistedUser}
                                disabled={!newUserPsid.trim() || addingUser}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-bold bg-red-500 hover:bg-red-600 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                {addingUser ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        Blocking...
                                    </>
                                ) : (
                                    <>
                                        <UserX className="w-3.5 h-3.5" />
                                        Confirm Block
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
