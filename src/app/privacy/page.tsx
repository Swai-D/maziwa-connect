import LegalPage, { legalMetadata } from "@/components/legal/LegalPage";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("privacy");

/** Public: anyone can read the Privacy Policy without signing in. */
export default function PrivacyPage() {
  return <LegalPage doc="privacy" />;
}
