import { getT } from "@/i18n/server";
import { supportContact } from "@/lib/help/contact";

export default async function ContactBox() {
  const { t } = await getT();
  const { phone, email } = supportContact();
  if (!phone && !email) return null;
  return (
    <div className="card dx-card mt-4">
      <div className="card-body">
        <h5 className="card-title">{t("help.contactTitle")}</h5>
        <p className="text-muted">{t("help.contactCopy")}</p>
        <div className="d-flex flex-wrap gap-2 mb-2">
          {phone && (
            <>
              <a className="btn btn-success btn-sm" href={`https://wa.me/${phone.replace("+", "")}`} target="_blank" rel="noopener noreferrer"><i className="bx bxl-whatsapp me-1" />{t("help.whatsapp")}</a>
              <a className="btn btn-outline-primary btn-sm" href={`tel:${phone}`}><i className="bx bx-phone me-1" />{t("help.call")}</a>
            </>
          )}
          {email && <a className="btn btn-outline-primary btn-sm" href={`mailto:${email}`}><i className="bx bx-envelope me-1" />{t("help.email")}</a>}
        </div>
        <div className="small text-muted">{t("help.contactHours")}</div>
      </div>
    </div>
  );
}
