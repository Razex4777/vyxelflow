/**
 * SlaRing — live SLA countdown for a pending ticket.
 * Shows how long until the AI auto-resumes (un-mutes) and answers with the
 * honest fallback. Turns amber, then red as the deadline approaches.
 */

import { useEffect, useState } from 'react';

interface SlaRingProps {
    /** When the AI raised its hand (ISO). */
    askedAt: string;
    /** Page SLA in minutes. */
    slaMinutes: number;
    size?: number;
}

const ACCENT = '#c5f04a';

function fmtRemaining(ms: number): string {
    if (ms <= 0) return 'now';
    const totalMin = Math.floor(ms / 60000);
    if (totalMin >= 60) {
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        return m ? `${h}h ${m}m` : `${h}h`;
    }
    if (totalMin >= 1) return `${totalMin}m`;
    return `${Math.max(1, Math.floor(ms / 1000))}s`;
}

export function SlaRing({ askedAt, slaMinutes, size = 44 }: SlaRingProps) {
    const [now, setNow] = useState(Date.now());

    // Tick every 15s — enough for a minute-grained countdown without churn.
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 15_000);
        return () => clearInterval(id);
    }, []);

    const slaMs = Math.max(1, slaMinutes) * 60_000;
    const elapsed = now - new Date(askedAt).getTime();
    const remaining = slaMs - elapsed;
    const ratio = Math.max(0, Math.min(1, remaining / slaMs));

    // Colour: green > 50%, amber 20–50%, red < 20% / overdue.
    const color = ratio > 0.5 ? ACCENT : ratio > 0.2 ? '#f5b94a' : '#f0564a';

    const stroke = 3.5;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const dash = c * ratio;

    return (
        <div className="group group/sla relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={`${dash} ${c}`}
                    style={{ transition: 'stroke-dasharray 0.5s ease, stroke 0.5s ease' }}
                />
            </svg>
            <span className="kb-tooltip kb-tooltip-bottom">
                {remaining > 0 ? `AI resumes in ${fmtRemaining(remaining)}` : 'SLA passed — AI is resuming'}
            </span>
            <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[9px] font-black leading-none" style={{ color }}>
                    {fmtRemaining(remaining)}
                </span>
            </div>
        </div>
    );
}
