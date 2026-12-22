import { useState } from "react";

import { Switch } from "~/components/ui/switch";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type SwitchExampleProps = {
  label: string;
  size?: "default" | "sm";
  defaultChecked?: boolean;
  disabled?: boolean;
};

const SwitchExample = ({ label, size, defaultChecked = false, disabled }: SwitchExampleProps) => {
  const [checked, setChecked] = useState(defaultChecked);

  return (
    <Switch
      size={size}
      checked={checked}
      onCheckedChange={setChecked}
      disabled={disabled}
      aria-label={label}
    />
  );
};

const LESSON_SEQUENCE_LABEL = "Wymuś sekwencję lekcji";

const SettingRowExample = () => {
  const [checked, setChecked] = useState(true);

  return (
    <div className="flex w-full max-w-sm items-start justify-between gap-x-mds-16">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-bold text-mds-text">{LESSON_SEQUENCE_LABEL}</p>
        <p className="text-xs text-mds-text-muted">Wymagaj ukończenia lekcji w kolejności</p>
      </div>
      <Switch
        size="sm"
        checked={checked}
        onCheckedChange={setChecked}
        aria-label={LESSON_SEQUENCE_LABEL}
      />
    </div>
  );
};

export const SwitchSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Warianty"
      description="Switch z app/components/ui/switch włącza albo wyłącza jedno ustawienie, które zapisuje się od razu. Włączony ma kolor Primary organizacji, wyłączony szary. Bez widocznej etykiety obok potrzebuje aria-label."
    />
    <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
      <ComponentExample
        label="Domyślny"
        code="<Switch checked={checked} onCheckedChange={setChecked} aria-label={label} />"
        description="44 × 24 px. Formularze i szuflady ustawień, np. ustawienia kursu."
      >
        <div className="flex items-center gap-x-mds-16">
          <SwitchExample label="Domyślny, wyłączony" />
          <SwitchExample label="Domyślny, włączony" defaultChecked />
        </div>
      </ComponentExample>
      <ComponentExample
        label="Mały"
        code={'<Switch size="sm" checked={checked} onCheckedChange={setChecked} />'}
        description="36 × 20 px. Gęste listy ustawień w kartach, np. karta ustawień na stronie kursu."
      >
        <div className="flex items-center gap-x-mds-16">
          <SwitchExample label="Mały, wyłączony" size="sm" />
          <SwitchExample label="Mały, włączony" size="sm" defaultChecked />
        </div>
      </ComponentExample>
      <ComponentExample
        label="Nieaktywny"
        code="<Switch disabled checked={checked} />"
        description="Gdy ustawienia nie da się teraz zmienić, np. w trakcie zapisu."
      >
        <div className="flex items-center gap-x-mds-16">
          <SwitchExample label="Nieaktywny, wyłączony" disabled />
          <SwitchExample label="Nieaktywny, włączony" defaultChecked disabled />
        </div>
      </ComponentExample>
      <ComponentExample
        label="Wiersz ustawienia"
        code={
          '<div className="flex items-start justify-between">\n  <div>{label}{description}</div>\n  <Switch size="sm" … />\n</div>'
        }
        description="Nazwa i opis po lewej, mały switch po prawej, wyrównane do góry."
      >
        <SettingRowExample />
      </ComponentExample>
    </ul>
  </section>
);
