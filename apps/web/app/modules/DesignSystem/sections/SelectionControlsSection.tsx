import { useId } from "react";

import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

import type { ComponentPropsWithoutRef } from "react";

type CheckboxExampleProps = {
  label: string;
} & Pick<ComponentPropsWithoutRef<typeof Checkbox>, "defaultChecked" | "checked" | "disabled">;

const CheckboxExample = ({ label, ...props }: CheckboxExampleProps) => {
  const checkboxId = useId();

  return (
    <div className="flex items-center gap-x-mds-8">
      <Checkbox id={checkboxId} {...props} />
      <Label htmlFor={checkboxId} className="body-sm text-mds-text">
        {label}
      </Label>
    </div>
  );
};

type RadioOption = { value: string; label: string; disabled?: boolean };

type RadioExampleProps = {
  name: string;
  options: RadioOption[];
  defaultValue?: string;
  disabled?: boolean;
};

const RadioExample = ({ name, options, defaultValue, disabled }: RadioExampleProps) => {
  const groupId = useId();

  return (
    <RadioGroup
      aria-label={name}
      defaultValue={defaultValue}
      disabled={disabled}
      className="gap-y-mds-12"
    >
      {options.map((option) => {
        const itemId = `${groupId}-${option.value}`;

        return (
          <div key={option.value} className="flex items-center gap-x-mds-8">
            <RadioGroupItem id={itemId} value={option.value} disabled={option.disabled} />
            <Label htmlFor={itemId} className="body-sm text-mds-text">
              {option.label}
            </Label>
          </div>
        );
      })}
    </RadioGroup>
  );
};

const FREQUENCY_OPTIONS: RadioOption[] = [
  { value: "daily", label: "Codziennie" },
  { value: "weekly", label: "Raz w tygodniu" },
  { value: "never", label: "Nigdy" },
];

export const SelectionControlsSection = () => (
  <section className="flex flex-col gap-y-mds-48">
    <div className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Checkbox"
        description="20 px, zaokrąglenie --mds-radius-control, obrys --mds-color-border-strong (3:1). Zaznaczony wypełnia się kolorem organizacji (--brand). Etykieta to Label powiązany przez htmlFor, więc kliknięcie w tekst też zaznacza."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2 xl:grid-cols-4">
        <ComponentExample label="Niezaznaczony" code={'<Checkbox id="zgoda" />'}>
          <CheckboxExample label="Akceptuję regulamin" />
        </ComponentExample>
        <ComponentExample label="Zaznaczony" code="<Checkbox defaultChecked />">
          <CheckboxExample label="Akceptuję regulamin" defaultChecked />
        </ComponentExample>
        <ComponentExample
          label="Częściowo zaznaczony"
          code='<Checkbox checked="indeterminate" />'
          description="Gdy zaznaczona jest tylko część elementów listy."
        >
          <CheckboxExample label="Wszystkie lekcje" checked="indeterminate" />
        </ComponentExample>
        <ComponentExample label="Wyłączony" code="<Checkbox disabled />">
          <div className="flex flex-col gap-y-mds-12">
            <CheckboxExample label="Niedostępne" disabled />
            <CheckboxExample label="Wymagane" defaultChecked disabled />
          </div>
        </ComponentExample>
      </ul>
    </div>

    <div className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Radio"
        description="RadioGroup i RadioGroupItem: ten sam rozmiar, obrys i fokus co Checkbox, ale okrągłe. Wybrana opcja ma obrys i kropkę w kolorze organizacji. Strzałki przenoszą wybór w grupie."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2 xl:grid-cols-3">
        <ComponentExample
          label="Grupa"
          code={
            '<RadioGroup defaultValue="weekly">\n  <RadioGroupItem id="weekly" value="weekly" />\n  <Label htmlFor="weekly">Raz w tygodniu</Label>\n</RadioGroup>'
          }
          previewClassName="justify-start"
        >
          <RadioExample name="Powiadomienia" options={FREQUENCY_OPTIONS} defaultValue="weekly" />
        </ComponentExample>
        <ComponentExample
          label="Wyłączona opcja"
          code='<RadioGroupItem value="never" disabled />'
          previewClassName="justify-start"
        >
          <RadioExample
            name="Powiadomienia z wyłączoną opcją"
            options={FREQUENCY_OPTIONS.map((option) => ({
              ...option,
              disabled: option.value === "never",
            }))}
            defaultValue="daily"
          />
        </ComponentExample>
        <ComponentExample
          label="Wyłączona grupa"
          code="<RadioGroup disabled />"
          previewClassName="justify-start"
        >
          <RadioExample
            name="Powiadomienia wyłączone"
            options={FREQUENCY_OPTIONS}
            defaultValue="daily"
            disabled
          />
        </ComponentExample>
      </ul>
    </div>
  </section>
);
