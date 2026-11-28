import HeroSection from "@/components/home/HeroSection";
import AboutSection from "@/components/home/AboutSection";
import FeaturedEquipment from "@/components/home/FeaturedEquipment";
import ManufacturerLogos from "@/components/home/ManufacturerLogos";
import CTABanner from "@/components/home/CTABanner";
import { getHomepageData } from "@/lib/home";

export default async function HomePage() {
  const { curated, machines, activeCount } = await getHomepageData();

  return (
    <>
      <HeroSection machines={machines} activeCount={activeCount} />
      <ManufacturerLogos />
      <FeaturedEquipment curated={curated} machines={machines} />
      <AboutSection />
      <CTABanner />
    </>
  );
}
