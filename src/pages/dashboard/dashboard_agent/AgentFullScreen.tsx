/**
 * AgentFullScreen — Full-screen routed AI Agent view
 *
 * Renders at /dashboard/agent as a dedicated full-width section.
 * Uses absolute positioning to fill the entire MainContent glassmorphic
 * container (which already has `relative`), bypassing its padding
 * and max-width constraints so the agent occupies 100% of the panel.
 *
 * Animates on mount with a smooth fade + scale entrance.
 */

import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import AgentPanel from './AgentPanel';
import { usePage } from '../../../global/contexts/PageContext';
import { NoPagesState } from '../sections/ai-settings/components/NoPagesState';
import CrystalLoader from '../../../global/components/ui/CrystalLoader';

const AgentFullScreen = () => {
  const navigate = useNavigate();
  const { pages, isLoading: pagesLoading } = usePage();

  const handleClose = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/dashboard');
    }
  };

  if (pagesLoading && pages.length === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#18181b] via-[#121214] to-[#09090b]">
        <CrystalLoader size={100} />
      </div>
    );
  }

  if (pages.length === 0) {
    return (
      <div className="absolute inset-0 flex flex-col bg-gradient-to-br from-[#18181b] via-[#121214] to-[#09090b] p-4 sm:p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto w-full h-full flex flex-col pt-6 sm:pt-10 pb-4">
          <NoPagesState 
            title="AI Agent" 
            description="Interact with your connected platforms using the AI Agent"
            headerIcon={Sparkles}
            bodyTitle="No Integrations Connected"
            bodyText="Connect a platform first to use the AI Agent. The agent requires context from your integrations to assist you effectively."
          />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="absolute inset-0 flex flex-col bg-gradient-to-br from-[#18181b] via-[#121214] to-[#09090b]"
      initial={{ opacity: 0, y: 40, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ 
        duration: 0.5, 
        ease: [0.16, 1, 0.3, 1], // Custom bouncy ease out
      }}
    >
      <AgentPanel
        isOpen
        isDesktop
        onClose={handleClose}
        isFullScreen
      />
    </motion.div>
  );
};

export default AgentFullScreen;
