import { requireSection } from "@/lib/auth/guard";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import PageTitle from "../PageTitle";

export const metadata = { title: "Dashboard · Maziwa Connect" };

export default async function DashboardPage() {
  const session = await requireSection("dashboard");
  return (
    <>
      <PageTitle title="Dashboard" />
      <div className="row">
        <div className="col-xl-8">
          <div className="card">
            <div className="card-body">
              <h5 className="card-title mb-2">Welcome, {session.name}</h5>
              <p className="text-muted mb-0">
                You are signed in as <strong>{ROLE_LABELS[session.role]}</strong>. Litres collected,
                grade mix, pending approvals and payment status will appear here once deliveries are
                in place.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
