import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Plus, Minus, Zap, Shield, Rocket, Globe, Code, Lock } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const FAQS = [
  {
    question: "What exactly does the AI Business Agent do?",
    answer: "It acts as a tireless, autonomous co-pilot for your entire workflow. The agent manages customer inquiries, resolves standard support tickets, processes orders, and automates mundane tasks 24/7 without any downtime.",
    icon: Zap,
    category: "general"
  },
  {
    question: "Can the AI handle my social media accounts automatically?",
    answer: "Absolutely. Our Social Suite manages everything from publishing stories and replying to comments/DMs, to monitoring sentiment and tracking engagement across Facebook today — with Instagram and WhatsApp support coming soon.",
    icon: Globe,
    category: "social"
  },
  {
    question: "How difficult is it to integrate with my existing tools?",
    answer: "Integration is instant. We support 50+ platforms right out of the box including Shopify, Stripe, Supabase, Zendesk, and WhatsApp. For everything else, you can seamlessly connect via our custom webhook protocols.",
    icon: Code,
    category: "integration"
  },
  {
    question: "Do I need technical expertise to customize my AI agent?",
    answer: "Not at all. You can configure your agent's behavior, tone of voice, and platform permissions using our visual dashboard. Advanced users can write custom skills if needed, but our core offerings are completely code-free.",
    icon: Rocket,
    category: "customization"
  },
  {
    question: "Is my proprietary business data kept secure?",
    answer: "Security is built into our core architecture. Every bit of data is secured with AES-256 encryption. Plus, we employ strict data isolation per environment and never utilize your proprietary data to train our global models.",
    icon: Lock,
    category: "security"
  },
  {
    question: "Can I recover my data after deletion?",
    answer: "No. Once the deletion process is complete, all your data is permanently removed and cannot be recovered. We recommend exporting any data you need before requesting deletion.",
    icon: Shield,
    category: "data"
  },
  {
    question: "Will deleting my data affect my Facebook Page?",
    answer: "No. Deleting your Confirmily data only removes our access and stored data. Your Facebook Page, posts, and comments will remain untouched.",
    icon: Shield,
    category: "data"
  },
  {
    question: "What happens to conversations the bot already sent?",
    answer: "Messages already sent via Messenger will remain in the users' inboxes. We cannot delete messages from other users' Messenger conversations. Only our records of those conversations are deleted.",
    icon: Shield,
    category: "data"
  },
  {
    question: "How do I know my data has been deleted?",
    answer: "You will receive a confirmation email at your registered address once the deletion process is complete. The email will specify what data was removed and when.",
    icon: Shield,
    category: "data"
  }
];

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'general', label: 'General' },
  { id: 'social', label: 'Social' },
  { id: 'integration', label: 'Integrations' },
  { id: 'customization', label: 'Customization' },
  { id: 'security', label: 'Security' },
  { id: 'data', label: 'Data' },
];

/* ── Single FAQ Accordion Item ──────────────────────────────── */
function FaqItem({ faq, isOpen, onClick }: { faq: typeof FAQS[0], isOpen: boolean, onClick: () => void }) {
  const Icon = faq.icon;
  
  return (
    <motion.div 
      className="faq-item relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#1c221a] to-[#12141A] border border-[#C4F500]/10 ring-1 ring-inset ring-[#C4F500]/5 group shadow-[0_8px_30px_rgb(0,0,0,0.4)] transition-shadow duration-300 hover:shadow-[0_12px_40px_-5px_rgba(196,245,0,0.2)]"
    >
      {/* Background active state */}
      <motion.div 
        className="absolute inset-0 bg-zinc-700/30 pointer-events-none"
        initial={false}
        animate={{ opacity: isOpen ? 1 : 0 }}
        transition={{ duration: 0.4 }}
      />
      
      <button 
        onClick={onClick}
        className="relative z-10 w-full flex items-center gap-4 p-5 md:p-6 text-left outline-none"
      >
        {/* Icon */}
        <motion.div 
          className={`flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all duration-300 ${isOpen ? 'bg-gradient-to-b from-[#d4ff4a] to-[#C4F500] text-black shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] ring-1 ring-white/30' : 'bg-gradient-to-b from-zinc-800 to-zinc-900 border border-zinc-700 text-zinc-400 group-hover:bg-zinc-700 group-hover:text-zinc-200 ring-1 ring-inset ring-white/5'}`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <Icon className="w-5 h-5" />
        </motion.div>
        
        {/* Question */}
        <span className={`flex-1 text-[16px] md:text-[18px] font-semibold tracking-tight pr-4 transition-colors duration-300 ${isOpen ? 'text-zinc-100' : 'text-zinc-400 group-hover:text-zinc-200'}`}>
          {faq.question}
        </span>
        
        {/* Toggle */}
        <motion.div
          className={`flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 ${isOpen ? 'bg-gradient-to-b from-[#d4ff4a] to-[#C4F500] text-black shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] ring-1 ring-white/30' : 'bg-gradient-to-b from-zinc-800 to-zinc-900 border border-zinc-700 text-zinc-400 group-hover:bg-zinc-700 ring-1 ring-inset ring-white/5'}`}
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
        >
          {isOpen ? <Minus className="w-4 h-4 drop-shadow-sm" /> : <Plus className="w-4 h-4 drop-shadow-sm" />}
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.04, 0.62, 0.23, 0.98] }}
          >
            <div className="px-5 md:px-6 pb-6 pt-0 pl-[76px] md:pl-[80px]">
              <motion.p 
                className="text-[14px] md:text-[15px] text-zinc-400 leading-relaxed"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.1 }}
              >
                {faq.answer}
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ── FAQ Section — LTR Layout ───────────────────────────────── */
export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [activeCategory, setActiveCategory] = useState('all');
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredFaqs = activeCategory === 'all' 
    ? FAQS 
    : FAQS.filter(faq => faq.category === activeCategory);

  useGSAP(() => {
    if (!containerRef.current) return;

    // Kill existing tweens/ScrollTriggers scoped to this container
    const leftCol = containerRef.current.querySelector('.faq-left-col') as HTMLElement | null;
    const faqItems = containerRef.current.querySelectorAll('.faq-item');

    // Kill stale tweens on these elements
    if (leftCol) gsap.killTweensOf(leftCol);
    faqItems.forEach((el) => gsap.killTweensOf(el));

    // Kill scoped ScrollTriggers (trigger can be a string or Element)
    ScrollTrigger.getAll().forEach((st) => {
      const trigger = st.vars.trigger;
      if (!trigger || !containerRef.current) return;

      // If trigger is a DOM element, check containment
      if (trigger instanceof Node) {
        if (containerRef.current.contains(trigger) || trigger === containerRef.current) {
          st.kill();
        }
      }
      // If trigger is a string selector, resolve it and check
      else if (typeof trigger === 'string') {
        const el = containerRef.current.querySelector(trigger);
        if (el) st.kill();
      }
    });

    // Reset elements to initial state before re-animating
    if (leftCol) {
      gsap.set(leftCol, { x: -50, opacity: 0 });
    }
    faqItems.forEach((el) => {
      gsap.set(el, { x: 30, opacity: 0 });
    });

    // Left column entrance (scoped selector)
    if (leftCol) {
      gsap.fromTo(leftCol,
        { x: -50, opacity: 0 },
        {
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top 80%',
          },
          x: 0,
          opacity: 1,
          duration: 1,
          ease: 'power3.out'
        }
      );
    }

    // FAQ items stagger entrance (scoped via querySelectorAll)
    const listContainer = containerRef.current.querySelector('.faq-list-container');
    if (faqItems.length > 0 && listContainer) {
      gsap.to(faqItems, {
        scrollTrigger: {
          trigger: listContainer,
          start: 'top 85%',
        },
        x: 0,
        opacity: 1,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power2.out',
      });
    }
  }, { scope: containerRef, dependencies: [activeCategory] });

  return (
    <section id="faq" ref={containerRef} className="relative py-24 md:py-32 overflow-hidden z-10">
      <div className="max-w-[1300px] mx-auto px-5 sm:px-6 lg:px-8">
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-20 items-start">
          
          {/* LEFT COLUMN: Header, Image Graphic, Categories */}
          <div className="faq-left-col lg:col-span-5 flex flex-col gap-10">
            
            <div>
              <motion.div 
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-800 border border-zinc-700 mb-6"
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5 }}
              >
                <span className="text-zinc-300 text-[11px] font-bold tracking-[0.15em] uppercase">Support</span>
              </motion.div>
              
              <h2 className="text-[40px] md:text-[56px] font-extrabold text-white leading-[1.1] tracking-tight mb-4">
                Frequently Asked <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#d4ff4a] to-[#9ABF00]">Questions</span>
              </h2>
              
              <p className="text-[16px] md:text-[18px] text-zinc-400">
                Everything you need to know about our AI agent platform and how it integrates into your workflow.
              </p>
            </div>

            {/* Stylized Gray Image/Graphic Block */}
            <div className="w-full aspect-[4/3] rounded-3xl bg-gradient-to-br from-zinc-800 to-zinc-950 border border-zinc-700/50 shadow-2xl relative overflow-hidden flex items-center justify-center">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:24px_24px] opacity-50" />
              {/* ⚡ REMOVED blur-xl and blur-2xl blobs — they force GPU blur during scroll */}
              <div className="z-10 bg-zinc-900 p-6 rounded-2xl border border-zinc-700 text-center">
                <Globe className="w-12 h-12 text-zinc-400 mx-auto mb-3" />
                <p className="text-zinc-300 font-semibold">24/7 Global Support</p>
                <p className="text-zinc-500 text-sm mt-1">We're here to help</p>
              </div>
            </div>

            {/* Categories */}
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <motion.button
                  key={cat.id}
                  onClick={() => { setActiveCategory(cat.id); setOpenIndex(null); }}
                  className={`px-5 py-2.5 rounded-full text-[13px] font-semibold tracking-wide transition-all duration-300 shadow-sm ${
                    activeCategory === cat.id 
                      ? 'bg-gradient-to-b from-[#d4ff4a] to-[#C4F500] text-black shadow-[0_4px_20px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.4)] ring-1 ring-white/40' 
                      : 'bg-gradient-to-b from-zinc-800 to-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-700/50 hover:shadow-[0_4px_15px_-5px_rgba(255,255,255,0.1)] ring-1 ring-inset ring-white/5'
                  }`}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {cat.label}
                </motion.button>
              ))}
            </div>

          </div>

          {/* RIGHT COLUMN: FAQ Accordions */}
          <div className="faq-list-container lg:col-span-7 flex flex-col gap-4">
            <AnimatePresence mode="wait">
              {filteredFaqs.map((faq, index) => (
                <FaqItem 
                  key={`${faq.category}-${index}`}
                  faq={faq} 
                  isOpen={openIndex === index} 
                  onClick={() => setOpenIndex(openIndex === index ? null : index)}
                />
              ))}
            </AnimatePresence>
            
            {filteredFaqs.length === 0 && (
              <motion.div 
                className="text-center py-16 text-zinc-500 bg-zinc-800/30 rounded-2xl border border-zinc-700/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                No FAQs in this category yet.
              </motion.div>
            )}
          </div>

        </div>

      </div>
    </section>
  );
}
