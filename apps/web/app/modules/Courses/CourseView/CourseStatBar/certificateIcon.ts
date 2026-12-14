import { createLucideIcon } from "lucide-react";

// Landscape certificate with a rosette, drawn on lucide's 24px grid so it matches the other line
// icons of the course details card. Paths follow the MIT-licensed Tabler "certificate" icon.
export const CertificateIcon = createLucideIcon("Certificate", [
  ["path", { d: "M12 15a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", key: "rosette" }],
  ["path", { d: "M13 17.5v4.5l2 -1.5l2 1.5v-4.5", key: "ribbon" }],
  [
    "path",
    {
      d: "M10 19h-5a2 2 0 0 1 -2 -2v-10c0 -1.1 .9 -2 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -1 1.73",
      key: "frame",
    },
  ],
  ["path", { d: "M6 9h12", key: "line-1" }],
  ["path", { d: "M6 12h3", key: "line-2" }],
  ["path", { d: "M6 15h2", key: "line-3" }],
]);
