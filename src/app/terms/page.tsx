import LegalPage, { legalMetadata } from "@/components/legal/LegalPage";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("terms");

/** Public: anyone can read the Terms of Service without signing in. */
export default function TermsPage() {
  return <LegalPage doc="terms" />;
}
