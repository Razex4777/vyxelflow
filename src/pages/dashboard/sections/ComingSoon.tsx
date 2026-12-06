import { useLocation } from 'react-router-dom';
import { Clock, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../../utils/cn';

const ComingSoon = () => {
  const location = useLocation();

  // Extract page name from path
  const pageName = location.pathname.split('/').pop() || 'Page';
  const formattedName = pageName.charAt(0).toUpperCase() + pageName.slice(1).replace(/-/g, ' ');

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 sm:px-6">
      <div className="mb-6 p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
        <Clock className="w-8 h-8 text-neutral-400 stroke-[1.5]" />
      </div>

      {/* Title */}
      <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-white mb-3">
        {formattedName}
      </h1>

      {/* Description */}
      <p className="text-sm sm:text-base text-neutral-400 max-w-sm mb-8 leading-relaxed">
        This feature is currently in development. We are working to make it available soon.
      </p>

      {/* Back Button */}
      <Link
        to="/dashboard"
        className={cn(
          "inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-colors",
          "bg-white/[0.03] border border-white/[0.08] text-neutral-300 hover:bg-white/[0.08] hover:text-white"
        )}
      >
        <ArrowLeft className="w-4 h-4" />
        Return Home
      </Link>
    </div>
  );
};

export default ComingSoon;
