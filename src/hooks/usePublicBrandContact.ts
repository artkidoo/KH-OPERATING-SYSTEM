import { useEffect, useState } from "react";
import { api } from "../services/api";

export interface PublicBrandContactInfo {
  emailConfirmedByOwner: boolean;
  officialEmail: string | null;
  whatsappNumber: string;
  whatsappHref: string;
  websiteUrl: string;
  location: string;
}

const DEFAULT_PUBLIC_CONTACT: PublicBrandContactInfo = {
  emailConfirmedByOwner: false,
  officialEmail: null,
  whatsappNumber: "+234-810-446-5924",
  whatsappHref: "https://wa.me/2348104465924",
  websiteUrl: "https://keedohub.com.ng",
  location: "Lagos, Nigeria",
};

let cachedContact: PublicBrandContactInfo | null = null;
let inflightRequest: Promise<PublicBrandContactInfo> | null = null;

export async function fetchPublicBrandContact(force = false): Promise<PublicBrandContactInfo> {
  if (!force && cachedContact) return cachedContact;
  if (!force && inflightRequest) return inflightRequest;

  inflightRequest = api.publicContent
    .getSeo()
    .then((res) => {
      const next: PublicBrandContactInfo = res.publicContact
        ? {
            emailConfirmedByOwner: Boolean(res.publicContact.emailConfirmedByOwner),
            officialEmail: res.publicContact.emailConfirmedByOwner
              ? res.publicContact.officialEmail || null
              : null,
            whatsappNumber: res.publicContact.whatsappNumber || DEFAULT_PUBLIC_CONTACT.whatsappNumber,
            whatsappHref: res.publicContact.whatsappHref || DEFAULT_PUBLIC_CONTACT.whatsappHref,
            websiteUrl: res.publicContact.websiteUrl || DEFAULT_PUBLIC_CONTACT.websiteUrl,
            location: res.publicContact.location || DEFAULT_PUBLIC_CONTACT.location,
          }
        : DEFAULT_PUBLIC_CONTACT;
      cachedContact = next;
      return next;
    })
    .catch(() => DEFAULT_PUBLIC_CONTACT)
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

export function usePublicBrandContact(): PublicBrandContactInfo {
  const [contact, setContact] = useState<PublicBrandContactInfo>(() => cachedContact || DEFAULT_PUBLIC_CONTACT);

  useEffect(() => {
    let active = true;
    const load = (force = false) => {
      void fetchPublicBrandContact(force).then((next) => {
        if (active) setContact(next);
      });
    };
    load(false);
    const onRefresh = () => load(true);
    window.addEventListener("keedohub:seo-updated", onRefresh);
    window.addEventListener("keedohub:brand-kit-updated", onRefresh);
    return () => {
      active = false;
      window.removeEventListener("keedohub:seo-updated", onRefresh);
      window.removeEventListener("keedohub:brand-kit-updated", onRefresh);
    };
  }, []);

  return contact;
}
