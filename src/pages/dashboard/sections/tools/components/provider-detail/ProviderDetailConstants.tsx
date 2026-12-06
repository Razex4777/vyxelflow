import {
    Globe, Package, Settings,
    Clock, CalendarDays, UserPlus, Activity, CalendarPlus, Users,
    Network, FileJson, ShieldCheck, Search, Newspaper, MapPin,
    PackageOpen, ShoppingBag, RefreshCcw, ShoppingCart, Ticket,
    CreditCard, Repeat, Receipt, MessageSquare, PhoneCall,
    Wallet, Banknote, Scale, Zap, HelpCircle
} from 'lucide-react';

// ─── Icon Map (for overview feature cards) ──────────────────────────────────

export const ICON_MAP: Record<string, React.ElementType> = {
    Clock, CalendarDays, UserPlus, Activity, CalendarPlus, Users,
    Network, FileJson, ShieldCheck, Search, Newspaper, MapPin,
    PackageOpen, ShoppingBag, RefreshCcw, ShoppingCart, Ticket,
    CreditCard, Repeat, Receipt, MessageSquare, PhoneCall,
    Wallet, Banknote, Scale, Zap, HelpCircle
};

// ─── Tab Types ──────────────────────────────────────────────────────────────

export type TabId = 'overview' | 'tools' | 'setup';

export interface Tab {
    id: TabId;
    label: string;
    icon: React.ReactNode;
}

export const TABS: Tab[] = [
    { id: 'overview', label: 'Overview', icon: <Globe className="w-4 h-4" /> },
    { id: 'tools', label: 'Tools', icon: <Package className="w-4 h-4" /> },
    { id: 'setup', label: 'Setup', icon: <Settings className="w-4 h-4" /> },
];
