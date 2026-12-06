import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { cn } from '../../../../../../../utils/cn';
import { PERSONALITY_TEMPLATES, PersonalityTemplate } from '../templates/data';

interface TemplatesGalleryProps {
    onSelect: (template: PersonalityTemplate) => void;
}

const TemplatesGallery = ({ onSelect }: TemplatesGalleryProps) => {
    return (
        <div className={cn(
            "mb-8",
            "-mx-4 px-4 overflow-x-auto pb-2 flex gap-3 snap-x snap-mandatory scrollbar-hide",
            "md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible"
        )}>
            {PERSONALITY_TEMPLATES.map((template, idx) => (
                <motion.div
                    key={template.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.06 }}
                    className={cn(
                        "snap-start min-w-[260px] md:min-w-0",
                        "rounded-2xl border p-3.5 transition-all duration-300",
                        "hover:-translate-y-0.5",
                        "bg-white/[0.02] border-white/10 hover:border-blue-500/25"
                    )}
                >
                    <div className="flex items-start gap-3">
                        <div className={cn(
                            "h-11 w-11 rounded-2xl overflow-hidden ring-1 flex items-center justify-center flex-shrink-0",
                            "bg-white/[0.03] ring-white/[0.08]"
                        )}>
                            <img
                                src={template.avatar}
                                alt={template.role}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    if (!target.src.includes('dicebear')) {
                                        target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${template.name}`;
                                    }
                                }}
                            />
                        </div>

                        <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <h4 className={cn(
                                        "text-sm font-bold tracking-tight truncate",
                                        "text-white"
                                    )}>
                                        {template.role}
                                    </h4>
                                    <p className={cn(
                                        "text-[10px] font-bold uppercase tracking-widest opacity-80",
                                        "text-zinc-500"
                                    )}>
                                        {template.name}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => onSelect(template)}
                                    className={cn(
                                        "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black uppercase tracking-widest transition-colors",
                                        "bg-white/10 text-white hover:bg-blue-600 hover:text-white"
                                    )}
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    Apply
                                </button>
                            </div>

                            <p className={cn(
                                "mt-2 text-xs leading-relaxed line-clamp-2",
                                "text-neutral-400"
                            )}>
                                {template.description}
                            </p>

                            <div className="mt-3 flex flex-wrap gap-1.5">
                                {template.traits.map(trait => (
                                    <span
                                        key={trait}
                                        className={cn(
                                            "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
                                            "bg-white/5 border-white/10 text-neutral-300"
                                        )}
                                    >
                                        {trait}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </motion.div>
            ))}
        </div>
    );
};

export default TemplatesGallery;
