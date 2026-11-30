import Image from "next/image";
import type { Key, TFn } from "@/i18n";
import { ageMonths, summarizeHerd, vaccinationState, type AnimalView } from "@/lib/herd/core";
import AnimalModal from "./AnimalModal";

const VAX_TONE = { current: "success", overdue: "warning", never: "secondary" } as const;
const STATUS_TONE = { ACTIVE: "success", SOLD: "secondary", DIED: "danger" } as const;

function ageText(t: TFn, birthDate: string | null, asOf: string): string {
  const m = ageMonths(birthDate, asOf);
  if (m === null) return t("herd.ageUnknown");
  return m >= 24 ? t("herd.ageYears", { n: Math.floor(m / 12) }) : t("herd.ageMonths", { n: m });
}

/** The animals of one farmer. Insurers need the animals, not only the milk. */
export default function HerdCard({ farmerId, animals, asOf, t }: { farmerId: string; animals: AnimalView[]; asOf: string; t: TFn }) {
  const s = summarizeHerd(animals, asOf);

  return (
    <div className="card dx-card mb-0">
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
          <div className="d-flex align-items-center gap-2">
            <Image src="/assets/images/cow.png" alt="" aria-hidden="true" width={48} height={48} />
            <h5 className="card-title mb-0">{t("herd.title")}</h5>
          </div>
          <AnimalModal farmerId={farmerId} />
        </div>
        <div className="text-muted dx-s mb-3">{t("herd.intro")}</div>

        {animals.length === 0 ? (
          <p className="text-muted mb-0">{t("herd.empty")}</p>
        ) : (
          <>
            <p className="mb-3">
              {s.active
                ? t("herd.summary", { active: s.active, females: s.activeFemales, pct: Math.round((s.vaccinatedShare ?? 0) * 100) })
                : t("herd.summaryNone")}
            </p>
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th>{t("herd.field.tag")}</th>
                    <th>{t("herd.field.sex")}</th>
                    <th>{t("herd.field.breed")}</th>
                    <th>{t("herd.field.age")}</th>
                    <th>{t("herd.field.vaccination")}</th>
                    <th>{t("herd.field.status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {animals.map((a) => {
                    const vax = vaccinationState(a, asOf);
                    return (
                      <tr key={a.id}>
                        <td className="fw-medium">
                          <span className="d-inline-flex align-items-center gap-2">
                            <Image src="/assets/images/cow-head.png" alt="" aria-hidden="true" width={32} height={32} />
                            {a.tag}
                          </span>
                        </td>
                        <td>{t(`herd.sex.${a.sex}` as Key)}</td>
                        <td>{a.breed ? t(`herd.breed.${a.breed}` as Key) : t("herd.breed.unknown")}</td>
                        <td>{ageText(t, a.birthDate, asOf)}</td>
                        <td>
                          <span className={`badge bg-${VAX_TONE[vax]}-subtle text-${VAX_TONE[vax]} font-size-12`}>{t(`herd.vax.${vax}` as Key)}</span>
                        </td>
                        <td>
                          <span className={`badge bg-${STATUS_TONE[a.status]}-subtle text-${STATUS_TONE[a.status]} font-size-12`}>{t(`herd.status.${a.status}` as Key)}</span>
                        </td>
                        <td className="text-end">
                          <AnimalModal farmerId={farmerId} animal={a} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
