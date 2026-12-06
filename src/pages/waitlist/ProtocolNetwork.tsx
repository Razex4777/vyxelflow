import { useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

type SystemNode = {
  id: string;
  label: string;
  meta: string;
  x: number;
  y: number;
  side: 'left' | 'right';
  tone: 'lime' | 'gold' | 'blue' | 'red';
};

const NODES: SystemNode[] = [
  { id: 'bridge', label: 'Comment Bridge', meta: 'Public → private', x: 154, y: 154, side: 'left', tone: 'lime' },
  { id: 'moderation', label: 'Moderation', meta: 'Policy + strikes', x: 138, y: 288, side: 'left', tone: 'gold' },
  { id: 'spam', label: 'Anti-Spam', meta: 'Noise filtered', x: 168, y: 422, side: 'left', tone: 'lime' },
  { id: 'soul', label: 'Anticipatory Soul', meta: 'Next useful step', x: 224, y: 556, side: 'left', tone: 'blue' },
  { id: 'urgence', label: 'Urgence', meta: 'Priority handover', x: 1046, y: 154, side: 'right', tone: 'red' },
  { id: 'voice', label: 'Voice', meta: 'Darija understood', x: 1062, y: 288, side: 'right', tone: 'lime' },
  { id: 'tools', label: 'Connected Tools', meta: '10,000+ actions', x: 1032, y: 422, side: 'right', tone: 'gold' },
  { id: 'owner', label: 'Owner Inbox', meta: 'Human control', x: 976, y: 556, side: 'right', tone: 'blue' },
];

const COLORS = { lime: '#c4f500', gold: '#d4af37', blue: '#70d6ff', red: '#ff6b6b' };

const ROUTES = NODES.map((node) => {
  const startX = node.side === 'left' ? node.x + 106 : node.x - 106;
  const coreX = node.side === 'left' ? 498 : 702;
  const bendX = node.side === 'left' ? 350 : 850;
  return `M${startX} ${node.y} C${bendX} ${node.y} ${bendX} ${360 + (node.y - 356) * .28} ${coreX} ${360 + (node.y - 356) * .15}`;
});

export default function ProtocolNetwork() {
  const root = useRef<HTMLElement>(null);
  const [activeNode, setActiveNode] = useState<string | null>(null);

  useGSAP(() => {
    const frame = root.current;
    if (!frame) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const timeline = gsap.timeline({ defaults: { ease: 'power3.out' }, scrollTrigger: { trigger: frame, start: 'top 78%', once: true } });
      timeline
        .from(frame, { autoAlpha: 0, scale: .985, duration: .7 })
        .from('.route-stream', { autoAlpha: 0, duration: .8, stagger: .05 }, '<.08')
        .from('.system-node', { autoAlpha: 0, scale: .88, duration: .5, stagger: { amount: .5, from: 'center' } }, '<.2')
        .from('.core-ring', { autoAlpha: 0, scale: .5, rotation: -50, duration: .9, stagger: .08 }, '<')
        .from('.hud-item', { autoAlpha: 0, y: 10, duration: .35, stagger: .06 }, '-=.35');

      gsap.to('.activity-bar', { scaleX: .25, transformOrigin: 'left center', duration: .8, stagger: .13, repeat: -1, yoyo: true, ease: 'sine.inOut' });
      gsap.to('.route-receive', { strokeDashoffset: -54, duration: 1.35, repeat: -1, ease: 'none', delay: .9 });
      gsap.to('.route-send', { strokeDashoffset: 54, duration: 1.8, repeat: -1, ease: 'none', delay: .9 });
    });
    return () => mm.revert();
  }, { scope: root });

  return (
    <section ref={root} aria-labelledby="network-title" className="network-frame relative left-1/2 w-[calc(100vw-16px)] max-w-[1920px] -translate-x-1/2 overflow-hidden rounded-[30px] border border-white/[0.09] bg-[#080e18] p-4 shadow-[0_35px_100px_-55px_rgba(0,0,0,.95)] sm:p-7 lg:px-[clamp(28px,3vw,64px)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(196,245,0,.06),transparent_30%),linear-gradient(rgba(255,255,255,.012)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.012)_1px,transparent_1px)] bg-[size:auto,32px_32px,32px_32px]" />
      <header className="relative z-10 mx-auto mb-1 flex w-full max-w-[1720px] flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.24em] text-[#c4f500]">Vyxel orchestration control plane</p>
          <h2 id="network-title" className="mt-2 text-2xl font-black tracking-[-.04em] sm:text-4xl">Every signal. Every protocol. One decision layer.</h2>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold">
          <span className="rounded-full border border-[#c4f500]/20 bg-[#c4f500]/[.06] px-3 py-1.5 text-[#c4f500]"><i className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#c4f500]" />SYSTEM LIVE</span>
          <span className="hidden rounded-full border border-white/[.08] px-3 py-1.5 text-zinc-500 sm:block">8 ROUTES · 24ms</span>
        </div>
      </header>

      <div className="relative z-10 py-6 lg:hidden">
        <div className="relative mx-auto mb-7 flex h-36 w-36 items-center justify-center rounded-full border border-[#c4f500]/35 bg-[radial-gradient(circle,rgba(196,245,0,.16),#080d16_68%)] shadow-[0_0_55px_rgba(196,245,0,.08)]">
          <span className="absolute inset-2 rounded-full border border-dashed border-[#c4f500]/20" />
          <img src="/vyxel-logo-transparent.webp" alt="" width="72" height="72" className="h-[72px] w-[72px] object-contain" />
          <span className="absolute -bottom-3 rounded-full border border-[#c4f500]/20 bg-[#0d1622] px-3 py-1 text-[9px] font-black tracking-[.18em] text-[#c4f500]">VYXEL CORE</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {NODES.map((node, index) => {
            const color = COLORS[node.tone];
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setActiveNode(activeNode === node.id ? null : node.id)}
                className="relative min-h-[112px] overflow-hidden rounded-2xl border bg-[#101925] p-3 text-left transition active:scale-[.98]"
                style={{ borderColor: activeNode === node.id ? `${color}aa` : `${color}35` }}
                aria-pressed={activeNode === node.id}
              >
                <span className="mb-4 flex items-center justify-between">
                  <i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 14px ${color}` }} />
                  <span className="text-[9px] font-black text-zinc-600">0{index + 1}</span>
                </span>
                <strong className="block text-xs leading-5 text-white">{node.label}</strong>
                <span className="mt-1 block text-[9px] font-bold uppercase tracking-[.08em] text-zinc-500">{node.meta}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/[.06] bg-white/[.025] px-4 py-3 text-[10px] font-bold text-zinc-500">
          <span><i className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#c4f500]" />Realtime event bus</span>
          <span className="text-[#70d6ff]">Owner control ready</span>
        </div>
      </div>

      <svg viewBox="0 0 1200 690" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Detailed animated Vyxel Flow orchestration map connecting Messenger inputs, eight protocols, approval gates, tools, and Owner Inbox" className="relative z-10 mx-auto hidden h-[clamp(620px,76vh,860px)] w-full max-w-[1800px] select-none lg:block">
        <defs>
          <radialGradient id="coreFill"><stop stopColor="#c4f500" stopOpacity=".21"/><stop offset=".52" stopColor="#111a27"/><stop offset="1" stopColor="#080d16"/></radialGradient>
          <linearGradient id="limeRoute"><stop stopColor="#c4f500" stopOpacity=".2"/><stop offset=".6" stopColor="#c4f500"/><stop offset="1" stopColor="#eaff82" stopOpacity=".45"/></linearGradient>
          <filter id="signalGlow"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="softGlow"><feGaussianBlur stdDeviation="10"/></filter>
          <pattern id="microGrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#fff" strokeOpacity=".025"/></pattern>
        </defs>
        <rect x="2" y="2" width="1196" height="686" rx="28" fill="url(#microGrid)" stroke="#fff" strokeOpacity=".04" />

        <g className="hud-item">
          <rect x="38" y="30" width="236" height="68" rx="16" fill="#0d1622" stroke="#fff" strokeOpacity=".08" />
          <text x="58" y="54" fill="#71717a" fontSize="10" fontWeight="700" letterSpacing="1.4">INBOUND · MESSENGER</text>
          <circle cx="61" cy="76" r="7" fill="#168aff"/><text x="78" y="81" fill="#e4e4e7" fontSize="13" fontWeight="700">Comment + DM + Voice</text>
        </g>
        <g className="hud-item">
          <rect x="926" y="30" width="236" height="68" rx="16" fill="#0d1622" stroke="#fff" strokeOpacity=".08" />
          <text x="946" y="54" fill="#71717a" fontSize="10" fontWeight="700" letterSpacing="1.4">EXECUTION · GUARDED</text>
          <circle cx="949" cy="76" r="7" fill="#d4af37"/><text x="966" y="81" fill="#e4e4e7" fontSize="13" fontWeight="700">Approval before writes</text>
        </g>

        {ROUTES.map((route, index) => {
          const color = COLORS[NODES[index].tone];
          const isActive = activeNode === null || activeNode === NODES[index].id;
          return <g key={route} opacity={isActive ? 1 : .18} className="transition-opacity duration-300">
            <path d={route} fill="none" stroke="#283444" strokeWidth="7" opacity=".42" />
            <path className="route-stream route-receive" d={route} fill="none" stroke={index % 2 ? color : 'url(#limeRoute)'} strokeWidth="2.4" strokeDasharray="10 17" strokeDashoffset="0" filter="url(#signalGlow)" />
            <path className="route-stream route-send" d={route} fill="none" stroke={color} strokeOpacity=".38" strokeWidth="1.25" strokeDasharray="3 24" strokeDashoffset="0" />
          </g>;
        })}

        <g opacity=".1"><circle cx="600" cy="356" r="142" fill="#c4f500" filter="url(#softGlow)" /></g>
        <g className="core-ring" opacity=".65">
          <circle cx="600" cy="356" r="134" fill="none" stroke="#c4f500" strokeOpacity=".18" strokeDasharray="3 16" />
        </g>
        <g className="core-ring" opacity=".7">
          <circle cx="600" cy="356" r="111" fill="none" stroke="#d4af37" strokeOpacity=".28" strokeDasharray="52 20 6 18" />
        </g>
        <g className="core-ring">
          <circle cx="600" cy="356" r="92" fill="url(#coreFill)" stroke="#c4f500" strokeOpacity=".5" />
          <circle cx="600" cy="356" r="72" fill="#070c14" stroke="#fff" strokeOpacity=".08" />
          <image href="/vyxel-logo-transparent.webp" x="564" y="296" width="72" height="72" preserveAspectRatio="xMidYMid meet" />
          <text x="600" y="386" fill="#c4f500" fontSize="11" fontWeight="900" textAnchor="middle" letterSpacing="2.5">VYXEL CORE</text>
          <rect x="548" y="397" width="104" height="17" rx="8.5" fill="#fff" fillOpacity=".035" stroke="#fff" strokeOpacity=".06" />
          <text x="600" y="408.5" fill="#8a8a93" fontSize="6.7" fontWeight="800" textAnchor="middle" letterSpacing=".75">INTENT / MEMORY / POLICY</text>
        </g>

        {NODES.map((node, index) => {
          const color = COLORS[node.tone];
          const x = node.x - 106;
          return <g key={node.id} className="system-node cursor-pointer" onMouseEnter={() => setActiveNode(node.id)} onMouseLeave={() => setActiveNode(null)} opacity={activeNode === null || activeNode === node.id ? 1 : .42}>
            <rect x={x} y={node.y - 45} width="212" height="90" rx="20" fill="#101925" stroke={color} strokeOpacity={activeNode === node.id ? .8 : .32} strokeWidth={activeNode === node.id ? 2 : 1} />
            <circle cx={x + 28} cy={node.y - 9} r="10" fill={color} opacity=".13"/><circle cx={x + 28} cy={node.y - 9} r="4" fill={color} />
            <text x={x + 47} y={node.y - 3} fill="#f4f4f5" fontSize="15" fontWeight="800">{node.label}</text>
            <text x={x + 20} y={node.y + 23} fill="#71717a" fontSize="10" fontWeight="700" letterSpacing=".7">{node.meta.toUpperCase()}</text>
            <g transform={`translate(${x + 152} ${node.y + 17})`}>
              {[0, 1, 2, 3].map((bar) => <rect key={bar} className="activity-bar" x={bar * 10} y={-2 - bar * 2} width="6" height={8 + bar * 4} rx="2" fill={color} opacity={.35 + bar * .13} />)}
            </g>
          </g>;
        })}

        <g className="hud-item" transform="translate(36 660)">
          <text fill="#52525b" fontSize="9" fontWeight="800" letterSpacing="1.2">EVENT BUS</text><text x="82" fill="#a1a1aa" fontSize="10">Realtime</text><circle cx="143" cy="-3" r="3" fill="#c4f500"/>
        </g>
        <g className="hud-item" transform="translate(940 660)">
          <text fill="#52525b" fontSize="9" fontWeight="800" letterSpacing="1.2">HUMAN CONTROL</text><text x="122" fill="#a1a1aa" fontSize="10">Ready</text><circle cx="168" cy="-3" r="3" fill="#70d6ff"/>
        </g>
      </svg>
      <div className="relative z-10 mx-auto -mt-2 grid w-full max-w-[1720px] grid-cols-2 gap-2 border-t border-white/[.06] pt-4 text-center sm:grid-cols-4">
        {[['8', 'active routes'], ['10,000+', 'connected actions'], ['24ms', 'decision latency'], ['100%', 'owner control']].map(([value, label]) => (
          <div key={label} className="rounded-2xl border border-white/[.06] bg-white/[.025] px-3 py-3"><strong className="block text-sm text-[#c4f500]">{value}</strong><span className="text-[9px] font-bold uppercase tracking-[.12em] text-zinc-600">{label}</span></div>
        ))}
      </div>
    </section>
  );
}
