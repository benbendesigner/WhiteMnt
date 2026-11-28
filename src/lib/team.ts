import { GlobeIcon, MailIcon, PhoneIcon, SmartphoneIcon, type LucideIcon } from "lucide-react";

export type Contact = {
  icon: LucideIcon;
  label: string;
  value: string;
  href: string;
  external?: boolean;
};

const phone = (label: string, number: string, icon: LucideIcon = PhoneIcon): Contact => ({
  icon,
  label,
  value: number,
  href: `tel:+1${number.replace(/\D/g, "")}`,
});

const email = (address: string): Contact => ({
  icon: MailIcon,
  label: "Email",
  value: address,
  href: `mailto:${address}`,
});

const website = (domain: string): Contact => ({
  icon: GlobeIcon,
  label: "Web",
  value: domain,
  href: `https://${domain}`,
  external: true,
});

export const team = [
  {
    name: "Martin Kenner",
    title: "President, Commission Brokers Inc.",
    photo: "/marty-kenner.jpg",
    photoAlt: "Martin Kenner at the Commission Brokers trade show booth",
    photoPosition: "object-[50%_40%]",
    bio: [
      "With over 55 years of direct experience in the wire, cable, braiding, and wire harness industries, Martin Kenner provides expert machinery brokering, appraisals, and plant liquidations. Since 1969, he has partnered with corporations, financial institutions, and bankruptcy courts to establish equipment values, manage plant sales, and facilitate direct customer-to-customer equipment brokering worldwide.",
      "A Lifetime Member of the Wire Association International and recipient of the 2004 Charles D. Scott Distinguished Career Award, Martin combines deep technical market knowledge with comprehensive consignment and rebuilding services to support clients across the industry.",
    ],
    contacts: [
      phone("Office", "401-943-3777"),
      phone("Mobile", "401-225-3777", SmartphoneIcon),
      email("marty137@aol.com"),
      website("commissionbrokers.com"),
    ],
  },
  {
    name: "Alan Sorensen",
    title: "Owner & Technical Advisor, White Mountain Representatives",
    photo: "/alan-sorensen-new.jpg",
    photoAlt: "Alan Sorensen, owner of White Mountain Representatives",
    photoPosition: "object-[50%_20%]",
    bio: [
      "As a hands-on owner and technician, Alan Sorensen provides the attentive, old-fashioned service that is increasingly hard to find in today's market. Before founding White Mountain Representatives, he served as Sales Manager and Technical Advisor at Carpenter Mfg., partnering with customers worldwide to solve complex wire processing challenges and develop practical equipment solutions.",
      "Today, Alan brings that same responsive, knowledgeable, and dedicated service to wire assembly operations throughout New England and beyond. Supported by an expanded portfolio of machinery, parts, and brokering services, his top priority is to understand each client's specific production needs, act as a trusted technical partner, and help their business succeed.",
    ],
    contacts: [
      phone("Mobile", "315-391-2534", SmartphoneIcon),
      email("whitemtnrep@gmail.com"),
      website("www.whitemtnrep.com"),
    ],
  },
];
