import { useId } from "react";

import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type FieldExampleProps = {
  label: string;
  placeholder?: string;
  defaultValue?: string;
  type?: string;
  disabled?: boolean;
  error?: string;
};

const FieldExample = ({
  label,
  placeholder,
  defaultValue,
  type,
  disabled,
  error,
}: FieldExampleProps) => {
  const inputId = useId();
  const errorId = useId();

  return (
    <div className="flex w-full flex-col gap-y-mds-8">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        type={type}
        placeholder={placeholder}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <div id={errorId}>
          <FormValidationError message={error} />
        </div>
      )}
    </div>
  );
};

export const InputsSection = () => (
  <div className="flex flex-col gap-y-mds-64">
    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Stany"
        description="Tło --mds-color-bg-field, obramowanie --mds-color-border. Hover wzmacnia obramowanie, fokus zmienia je na Primary 300 organizacji, błąd na --mds-color-border-error."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
        <ComponentExample
          label="Pusty"
          code={'<Label htmlFor="email">E-mail</Label>\n<Input id="email" placeholder="…" />'}
          description="Placeholder to przykład, nie etykieta. Etykieta zawsze nad polem."
          previewClassName="items-start"
        >
          <FieldExample label="E-mail" type="email" placeholder="jan.kowalski@firma.pl" />
        </ComponentExample>
        <ComponentExample
          label="Wypełniony"
          code='<Input defaultValue="…" />'
          description="Kliknij w pole, żeby zobaczyć fokus."
          previewClassName="items-start"
        >
          <FieldExample label="Nazwa kursu" defaultValue="Bezpieczeństwo informacji 2026" />
        </ComponentExample>
        <ComponentExample
          label="Błąd"
          code={'<Input aria-invalid aria-describedby="…" />\n<FormValidationError message="…" />'}
          description="aria-invalid włącza czerwone obramowanie. Połącz pole z komunikatem przez aria-describedby."
          previewClassName="items-start"
        >
          <FieldExample
            label="E-mail"
            type="email"
            defaultValue="jan.kowalski@"
            error="Podaj poprawny adres e-mail."
          />
        </ComponentExample>
        <ComponentExample
          label="Wyłączony"
          code="<Input disabled />"
          description="Krycie 50% i kursor not-allowed."
          previewClassName="items-start"
        >
          <FieldExample label="Organizacja" defaultValue="Mentingo" disabled />
        </ComponentExample>
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Typy"
        description="Radio, checkbox, color i range nie są polami tekstowymi: Input zostawia im ich własny wygląd."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-3">
        <ComponentExample
          label="Hasło"
          code='<Input type="password" />'
          previewClassName="items-start"
        >
          <FieldExample label="Hasło" type="password" defaultValue="tajnehaslo" />
        </ComponentExample>
        <ComponentExample
          label="Liczba"
          code='<Input type="number" />'
          previewClassName="items-start"
        >
          <FieldExample label="Limit uczestników" type="number" defaultValue="25" />
        </ComponentExample>
        <ComponentExample label="Data" code='<Input type="date" />' previewClassName="items-start">
          <FieldExample label="Termin" type="date" defaultValue="2026-12-31" />
        </ComponentExample>
      </ul>
    </section>
  </div>
);
