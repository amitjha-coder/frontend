import Footer from "@/components/common/Footer";
import Header from "@/components/header/Header";
import { AutoAuthPopup } from "@/components/auth/AutoAuthPopup";
import PopularSearches from "@/components/common/PopularSearches";
import VisitorTracking from "@/components/common/VisitorTracking";
import HomeInformationContent from "@/components/common/HomeInformationContent";
import FloatingActionButton from "@/components/common/FloatingActionButton";
import BookStoreRideTab from "@/components/common/BookStoreRideTab";
import { getHeaderMenu } from "@/lib/menus";
import { getSignupScratchConfig } from "@/lib/scratchCardServer";

export default async function FrontendLayout({ children }) {
  const [menuData, signupConfig] = await Promise.all([getHeaderMenu("main-menu-official"), getSignupScratchConfig()]);

  return (
    <>
      <Header menuData={menuData} />
      <VisitorTracking />
      {children}
      <Footer />
      {/* Both store blocks fetch their own dashboard-managed store data. */}
      <HomeInformationContent />
      <PopularSearches />
      {/* Dashboard signup settings rendered in, so the popup never falls back to old defaults. */}
      <AutoAuthPopup initialConfig={signupConfig} />
      <FloatingActionButton />
      <BookStoreRideTab />
    </>
  );
}

