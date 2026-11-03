import MarketingHeader from '@/components/MarketingHeader';
import SiteFooter from '@/components/SiteFooter';
import Hero from '@/components/landing/Hero';
import HowItWorks from '@/components/landing/HowItWorks';
import FormatGallery from '@/components/landing/FormatGallery';
import DisclosureNote from '@/components/landing/DisclosureNote';
import PricingTeaser from '@/components/landing/PricingTeaser';

export default function Landing() {
  return (
    <div className="min-h-screen bg-canvas">
      <MarketingHeader />
      <main>
        <Hero />
        <HowItWorks />
        <FormatGallery />
        <DisclosureNote />
        <PricingTeaser />
      </main>
      <SiteFooter />
    </div>
  );
}