import { Check, CircleDollarSign, Clock, Eye } from "lucide-react";

import { StatusBadge } from "~/components/ui/status-badge";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

export const StatusBadgeSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Warianty"
      description="Mała pigułka z ikoną 12 px i krótką etykietą All Round Gothic 600 wielkimi literami (12 px, odstęp liter 0.08em). Ikona jest opcjonalna i ukryta przed czytnikami ekranu, więc etykieta musi mówić wszystko. Wariant brand idzie za kolorem Primary organizacji."
    />
    <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
      <ComponentExample
        label="Accent"
        code={'<StatusBadge variant="accent" icon={Clock}>Przypisany</StatusBadge>'}
        description="Coś, co uczestnik ma zrobić, np. przypisany kurs na karcie kursu."
      >
        <StatusBadge variant="accent" icon={Clock}>
          Przypisany
        </StatusBadge>
      </ComponentExample>
      <ComponentExample
        label="Success"
        code={'<StatusBadge variant="success" icon={CircleDollarSign}>Darmowy</StatusBadge>'}
        description="Darmowa treść, np. darmowy rozdział płatnego kursu albo darmowe lekcje na karcie."
      >
        <StatusBadge variant="success" icon={CircleDollarSign}>
          Darmowy
        </StatusBadge>
      </ComponentExample>
      <ComponentExample
        label="Brand"
        code={'<StatusBadge variant="brand" icon={Eye}>Publiczny</StatusBadge>'}
        description="Informacja w kolorze organizacji, np. rozdział darmowego kursu dostępny bez logowania."
      >
        <StatusBadge variant="brand" icon={Eye}>
          Publiczny
        </StatusBadge>
      </ComponentExample>
      <ComponentExample
        label="Surface"
        code={'<StatusBadge variant="surface" icon={Check}>Ukończony</StatusBadge>'}
        description="Na zdjęciu albo ciemnym tle, np. ukończony kurs na obrazku karty."
        previewClassName="bg-mds-bg-inverse"
      >
        <StatusBadge variant="surface" icon={Check}>
          Ukończony
        </StatusBadge>
      </ComponentExample>
    </ul>
  </section>
);
