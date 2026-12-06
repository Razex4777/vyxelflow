import Navbar from './hero/Navbar';
import Hero from './hero/Hero';
import AboutUsSection from './about_us/AboutUsSection';
import BenefitsSection from './benefits/BenefitsSection';
import FeaturesSection from './features/FeaturesSection';
import HowItWorksSection from './how_it_works/HowItWorksSection';
import PricingSection from './pricing/PricingSection';
import TestimonialsSection from './testimonials/TestimonialsSection';
import CtaSection from './cta/CtaSection';
import FaqSection from './faq/FaqSection';
import VerticalBeams from './shared/VerticalBeams';
import Footer from './footer/Footer';

import ScrollToTop from './shared/ScrollToTop';

const LandingPage = () => {
  return (
      <div className="bg-black relative min-h-screen text-white selection:bg-[#C4F500]/30 selection:text-white overflow-x-clip">
        
        {/* Main Content Wrapper (The "Garage Door") */}
        <div className="relative z-10 w-full bg-[#0a0f1d] shadow-[0_40px_100px_rgba(0,0,0,0.8)] pb-10">
          
          {/* Ambient Backgrounds (Sticky to viewport as we scroll the main content) */}
          <div className="absolute inset-0 z-0 pointer-events-none overflow-clip">
            <div className="sticky top-0 h-screen w-full">
              {/* Animated Vertical Beams */}
              <VerticalBeams />
              {/* Ambient background glow */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_100%_at_50%_-20%,rgba(196,245,0,0.06),transparent)]"></div>
            </div>
          </div>

          <div className="relative z-10 w-full">
            <Navbar />
            <Hero />
            <AboutUsSection />
            <HowItWorksSection />
            <FeaturesSection />
            <BenefitsSection />
            <PricingSection />
            <TestimonialsSection />
            <CtaSection />
            <FaqSection />
          </div>
        </div>

      <Footer />
      <ScrollToTop />
    </div>
  );
};

export default LandingPage;
