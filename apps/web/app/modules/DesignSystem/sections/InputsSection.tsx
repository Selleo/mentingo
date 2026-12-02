import { format, parseISO } from "date-fns";
import { useId, useState } from "react";

import { DatePicker } from "~/components/DatePicker";
import { Calendar } from "~/components/ui/calendar";
import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { getDateLocale } from "~/utils/getDateLocale";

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

const DateFieldExample = () => {
  const [date, setDate] = useState<string | undefined>("2026-12-31");

  return (
    <div className="flex w-full max-w-sm flex-col gap-y-mds-8">
      <Label>Termin</Label>
      <DatePicker
        label="Termin"
        placeholder="Wybierz datę"
        value={date}
        className="w-full"
        onChange={setDate}
      />
    </div>
  );
};

const CALENDAR_EXAMPLE_DATE = "2026-12-31";

// The DatePicker popover, always open, so its look can be checked without clicking.
const CalendarExample = () => {
  const [date, setDate] = useState<Date | undefined>(parseISO(CALENDAR_EXAMPLE_DATE));
  const language = useLanguageStore((state) => state.language);

  return (
    <div className="w-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md">
      <Calendar
        variant="default"
        mode="single"
        captionLayout="dropdown-buttons"
        selected={date}
        defaultMonth={parseISO(CALENDAR_EXAMPLE_DATE)}
        onSelect={setDate}
        fromYear={2000}
        toYear={Number(format(new Date(), "yyyy")) + 1}
        weekStartsOn={1}
        locale={getDateLocale(language)}
      />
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
        <ComponentExample
          label="Data"
          code={'<DatePicker label="Termin" value="2026-12-31" onChange={…} />'}
          description='Button variant="field" z ikoną kalendarza i kalendarzem w popoverze. Zamiast natywnego <Input type="date" />.'
          previewClassName="items-start"
        >
          <DateFieldExample />
        </ComponentExample>
        <ComponentExample
          label="Kalendarz"
          code={
            '<Calendar variant="default" mode="single" captionLayout="dropdown-buttons" weekStartsOn={1} />'
          }
          description="To, co otwiera DatePicker po kliknięciu, pokazane na stałe. W aplikacji siedzi w PopoverContent (w-auto p-2)."
          previewClassName="items-start"
        >
          <CalendarExample />
        </ComponentExample>
      </ul>
    </section>
  </div>
);
