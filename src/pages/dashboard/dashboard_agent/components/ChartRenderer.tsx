import { useMemo, useRef, useState, useEffect } from 'react';
import {
    LineChart,
    Line,
    BarChart,
    Bar,
    AreaChart,
    Area,
    PieChart,
    Pie,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Cell,
    Legend
} from 'recharts';

interface ChartData {
    type?: 'line' | 'bar' | 'area' | 'pie';
    title?: string;
    xAxisKey?: string;
    yAxisKey?: string | string[];
    data: any[];
}

const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f43f5e', '#f59e0b', '#06b6d4'];

/**
 * Attempts to repair truncated/streaming JSON by:
 * 1. Extracting the FIRST complete top-level JSON object (ignores
 *    trailing markdown fences / second code-block content that the
 *    markdown parser may concatenate)
 * 2. If incomplete, closing unclosed brackets/braces/strings
 * 3. Stripping trailing incomplete key-value pairs and commas
 */
function tryRepairJson(raw: string): string | null {
    let trimmed = raw.trim();
    if (!trimmed) {
        console.log('[ChartRenderer] 🔧 tryRepairJson: empty input, returning null');
        return null;
    }

    console.log(`[ChartRenderer] 🔧 tryRepairJson: input length=${trimmed.length}, first 200 chars:`, trimmed.slice(0, 200));

    // ── Step 0: Extract FIRST top-level JSON object ──
    // The model may output multiple chart-json blocks in one message.
    // The markdown parser sometimes concatenates them:
    //   {...valid pie JSON...}```\n\n```chart-json\n{...bar JSON...
    // We must isolate just the first { ... } object.
    const firstObj = extractFirstJsonObject(trimmed);
    if (firstObj) {
        console.log(`[ChartRenderer] 🔧 extracted first JSON object (${firstObj.length} of ${trimmed.length} chars)`);
        trimmed = firstObj;
    }

    // Try direct parse
    try {
        JSON.parse(trimmed);
        console.log('[ChartRenderer] ✅ tryRepairJson: direct parse succeeded');
        return trimmed;
    } catch (e) {
        console.log(`[ChartRenderer] 🔧 tryRepairJson: direct parse failed (${(e as Error).message}), attempting repair...`);
    }

    // ── Step 1: Strip trailing incomplete key-value / comma ──
    const beforeKeyStrip = trimmed;
    trimmed = trimmed.replace(/,\s*"[^"]*"\s*:\s*$/, '');
    if (trimmed !== beforeKeyStrip) console.log('[ChartRenderer] 🔧 stripped trailing incomplete key-value');

    const beforeCommaStrip = trimmed;
    trimmed = trimmed.replace(/,\s*$/, '');
    if (trimmed !== beforeCommaStrip) console.log('[ChartRenderer] 🔧 stripped trailing comma');

    // ── Step 2: Track unclosed structures and close them ──
    const closers: string[] = [];
    let inString = false;
    let escaped = false;

    for (let i = 0; i < trimmed.length; i++) {
        const ch = trimmed[i];

        if (escaped) {
            escaped = false;
            continue;
        }

        if (ch === '\\' && inString) {
            escaped = true;
            continue;
        }

        if (ch === '"') {
            if (inString) {
                inString = false;
                closers.pop();
            } else {
                inString = true;
                closers.push('"');
            }
            continue;
        }

        if (inString) continue;

        if (ch === '{') closers.push('}');
        else if (ch === '[') closers.push(']');
        else if (ch === '}' || ch === ']') {
            if (closers.length > 0 && closers[closers.length - 1] === ch) {
                closers.pop();
            }
        }
    }

    // Close everything in reverse
    const suffix = closers.reverse().join('');
    const repaired = trimmed + suffix;

    if (suffix) {
        console.log(`[ChartRenderer] 🔧 appended closers: "${suffix}" (${suffix.length} chars)`);
    }

    try {
        JSON.parse(repaired);
        console.log('[ChartRenderer] ✅ tryRepairJson: repaired JSON is valid!');
        return repaired;
    } catch (e) {
        console.warn('[ChartRenderer] ❌ tryRepairJson: repair FAILED —', (e as Error).message);
        return null;
    }
}

/**
 * Extracts the first complete top-level JSON object from a string
 * that may contain trailing garbage (markdown fences, second code block, etc).
 * Returns null if no complete object is found (i.e. still streaming).
 */
function extractFirstJsonObject(text: string): string | null {
    const start = text.indexOf('{');
    if (start === -1) return null;

    let depth = 0;
    let inStr = false;
    let esc = false;

    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (esc) { esc = false; continue; }
        if (ch === '\\' && inStr) { esc = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === '{') depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0) {
                // Found the end of the first complete object
                return text.slice(start, i + 1);
            }
        }
    }

    // Object is not yet complete (still streaming) — return the partial
    // from start so the repair logic can close it
    return text.slice(start);
}

/**
 * Measures the container's inner dimensions (minus padding) and only
 * returns positive values when the parent is fully laid-out and visible.
 *
 * This replaces the broken ResponsiveContainer approach — Recharts'
 * ResponsiveContainer calculates `clientWidth - padding` which can go
 * negative when the sidebar is mid-transition or hidden off-screen.
 *
 * Instead, we directly measure the container and pass explicit width/height
 * as pixel values to the chart, completely bypassing ResponsiveContainer.
 */
function useContainerDimensions(ref: React.RefObject<HTMLDivElement | null>) {
    const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        let frameId: number;

        const measure = () => {
            const rect = el.getBoundingClientRect();
            // Subtract padding (16px = p-4 on each side = 32px total horizontal, 32px vertical)
            const w = Math.floor(rect.width) - 32;
            const h = Math.floor(rect.height) - 32;
            if (w > 0 && h > 0) {
                setDimensions({ width: w, height: h });
            } else {
                setDimensions(null);
            }
        };

        // Check immediately
        measure();

        // Observe for layout changes (sidebar open/close transitions)
        const observer = new ResizeObserver(() => {
            if (frameId) cancelAnimationFrame(frameId);
            frameId = requestAnimationFrame(measure);
        });

        observer.observe(el);
        return () => {
            observer.disconnect();
            if (frameId) cancelAnimationFrame(frameId);
        };
    }, [ref]);

    return dimensions;
}

/**
 * Detects whether the jsonString is still being streamed by tracking
 * if it has stabilized (unchanged for 600ms). During streaming, we
 * show a loading skeleton instead of a hard error.
 */
function useStreamingStability(jsonString: string) {
    const [isStable, setIsStable] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const prevRef = useRef(jsonString);
    const changeCountRef = useRef(0);

    useEffect(() => {
        // Reset stability whenever input changes
        if (jsonString !== prevRef.current) {
            changeCountRef.current++;
            console.log(`[ChartRenderer] ⏳ streaming: input changed (#${changeCountRef.current}), len=${jsonString.length}, resetting stability`);
            setIsStable(false);
            prevRef.current = jsonString;
        }

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            console.log(`[ChartRenderer] ✅ streaming: input STABLE after ${changeCountRef.current} changes, len=${jsonString.length}`);
            setIsStable(true);
        }, 600);

        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [jsonString]);

    return isStable;
}

export const ChartRenderer = ({ jsonString }: { jsonString: string }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const dims = useContainerDimensions(containerRef);
    const isStable = useStreamingStability(jsonString);

    const config = useMemo(() => {
        console.log(`[ChartRenderer] 📊 PARSE: jsonString len=${jsonString.length}, isStable=${isStable}`);
        console.log('[ChartRenderer] 📊 PARSE: raw input:', jsonString.slice(0, 300), jsonString.length > 300 ? '...' : '');

        // Try direct parse first, then attempt repair for streaming data
        const repairedJson = tryRepairJson(jsonString);
        if (!repairedJson) {
            console.warn('[ChartRenderer] 📊 PARSE: tryRepairJson returned null — cannot parse');
            return null;
        }

        try {
            const parsed = JSON.parse(repairedJson) as ChartData;
            console.log('[ChartRenderer] 📊 PARSE: success!', {
                type: parsed.type,
                title: parsed.title,
                xAxisKey: parsed.xAxisKey,
                dataRows: parsed.data?.length ?? 0,
                dataKeys: parsed.data?.[0] ? Object.keys(parsed.data[0]) : [],
            });
            return parsed;
        } catch (e) {
            console.warn('[ChartRenderer] 📊 PARSE: JSON.parse on repaired string failed:', (e as Error).message);
            return null;
        }
    }, [jsonString]);

    const isValid = config && Array.isArray(config.data) && config.data.length > 0;
    const isLoading = !isValid && !isStable;
    const isError = !isValid && isStable;

    const { type = 'line', data = [], title = 'Generating Chart...' } = config || {};
    const xAxisKey = config?.xAxisKey || (data.length > 0 ? Object.keys(data[0])[0] : '');

    let yKeys: string[] = [];
    if (isValid) {
        let { yAxisKey } = config;
        if (!yAxisKey) {
            const firstRow = data[0];
            const possibleKeys = Object.keys(firstRow).filter(k => k !== xAxisKey && typeof firstRow[k] === 'number');
            yAxisKey = possibleKeys.length > 0 ? possibleKeys : Object.keys(firstRow).filter(k => k !== xAxisKey);
        }
        yKeys = Array.isArray(yAxisKey) ? yAxisKey : [yAxisKey];
    }

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div 
                    className="bg-[#121216]/95 backdrop-blur-md border border-neutral-800 p-3 rounded-lg"
                    style={{ boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)' }}
                >
                    <p className="text-xs font-medium text-neutral-400 mb-2">{label}</p>
                    {payload.map((entry: any, index: number) => (
                        <div key={index} className="flex items-center gap-2 text-xs mb-1 last:mb-0">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                            <span className="text-neutral-300 capitalize">{entry.name}:</span>
                            <span className="font-medium text-white">{entry.value}</span>
                        </div>
                    ))}
                </div>
            );
        }
        return null;
    };

    /** Build the chart with explicit pixel dimensions — never negative */
    const renderChart = () => {
        if (isLoading) {
            return (
                <div className="w-full h-full flex items-center justify-center gap-3">
                    <div className="w-5 h-5 border-2 border-neutral-700 border-t-neutral-400 rounded-full animate-spin" />
                    <span className="text-xs text-neutral-500">Building chart…</span>
                </div>
            );
        }

        if (isError) {
            return (
                <div className="w-full h-full flex items-center justify-center">
                    <div className="px-4 py-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg">
                        Invalid chart data format.
                    </div>
                </div>
            );
        }

        if (!dims) {
            return (
                <div className="w-full h-full flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-neutral-700 border-t-neutral-400 rounded-full animate-spin" />
                </div>
            );
        }

        const { width, height } = dims;

        switch (type) {
            case 'bar':
                return (
                    <BarChart width={width} height={height} data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey={xAxisKey} stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                        {yKeys.map((key, i) => (
                            <Bar key={key} dataKey={key} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
                        ))}
                    </BarChart>
                );
            case 'area':
                return (
                    <AreaChart width={width} height={height} data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                            {yKeys.map((key, i) => {
                                const color = COLORS[i % COLORS.length];
                                return (
                                    <linearGradient key={`color-${key}`} id={`color-${key}`} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                                        <stop offset="95%" stopColor={color} stopOpacity={0} />
                                    </linearGradient>
                                );
                            })}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey={xAxisKey} stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                        {yKeys.map((key, i) => (
                            <Area key={key} type="monotone" dataKey={key} stroke={COLORS[i % COLORS.length]} fillOpacity={1} fill={`url(#color-${key})`} />
                        ))}
                    </AreaChart>
                );
            case 'pie': {
                const valKey = yKeys[0];
                return (
                    <PieChart width={width} height={height} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                        <Tooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                        <Pie
                            data={data}
                            dataKey={valKey}
                            nameKey={xAxisKey}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            stroke="none"
                        >
                            {data.map((_entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                    </PieChart>
                );
            }
            case 'line':
            default:
                return (
                    <LineChart width={width} height={height} data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey={xAxisKey} stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="rgba(255,255,255,0.2)" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                        {yKeys.map((key, i) => (
                            <Line
                                key={key}
                                type="monotone"
                                dataKey={key}
                                stroke={COLORS[i % COLORS.length]}
                                strokeWidth={2}
                                dot={{ fill: '#121216', strokeWidth: 2, r: 4 }}
                                activeDot={{ r: 6, stroke: 'none' }}
                            />
                        ))}
                    </LineChart>
                );
        }
    };

    return (
        <div 
            className="flex flex-col w-full my-4 bg-[#121216] border border-neutral-800 rounded-xl overflow-hidden" 
            style={{ 
                boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05)' 
            }}
        >
            <div className="px-4 py-3 border-b border-neutral-800 bg-[#16161a]">
                {isLoading ? (
                    <div className="h-4 w-48 bg-neutral-800 rounded animate-pulse" />
                ) : isError ? (
                    <h4 className="text-sm font-medium text-red-400">Chart Error</h4>
                ) : (
                    <h4 className="text-sm font-medium text-neutral-200">{title}</h4>
                )}
            </div>
            <div ref={containerRef} className="p-4 w-full h-[300px]">
                {renderChart()}
            </div>
        </div>
    );
};
