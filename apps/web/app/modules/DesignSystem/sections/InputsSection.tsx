import { format, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { DatePicker } from "~/components/DatePicker";
import { OptionPicker } from "~/components/OptionPicker/OptionPicker";
import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { getDateLocale } from "~/utils/getDateLocale";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

import type { FieldSize } from "~/components/ui/input";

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

const FILTER_OPTIONS = [
  { id: "all", label: "Wszystkie zasoby" },
  { id: "courses", label: "Kursy" },
  { id: "users", label: "Użytkownicy" },
];

const OptionPickerExample = () => {
  const [selectedId, setSelectedId] = useState("all");

  return (
    <OptionPicker
      label="Zasób"
      placeholder="Wszystkie zasoby"
      className="w-full sm:w-52"
      options={FILTER_OPTIONS}
      selectedIds={[selectedId]}
      onToggle={({ id }) => setSelectedId(id)}
    />
  );
};

const SelectSmallExample = () => {
  const selectId = useId();

  return (
    <div className="w-full sm:w-52">
      <Label htmlFor={selectId} className="sr-only">
        Zasób
      </Label>
      <Select defaultValue="all">
        <SelectTrigger id={selectId} size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FILTER_OPTIONS.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

type SearchExampleProps = {
  fieldSize?: FieldSize;
  defaultValue?: string;
  wrapperClassName?: string;
};

// SearchInput labelled with the app's own search label; clearable, so typing shows the X.
const SearchExample = ({ fieldSize, defaultValue = "", wrapperClassName }: SearchExampleProps) => {
  const { t } = useTranslation();
  const [value, setValue] = useState(defaultValue);

  return (
    <SearchInput
      fieldSize={fieldSize}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      clearable
      aria-label={t("common.other.search")}
      wrapperClassName={wrapperClassName}
      className="max-w-none"
    />
  );
};

const SmallSearchExample = ({ wrapperClassName }: { wrapperClassName?: string }) => (
  <SearchExample fieldSize="sm" wrapperClassName={wrapperClassName} />
);

// The small field in a filter bar, like the activity log toolbar.
const SmallFieldsRow = () => (
  <div className="flex w-full flex-wrap items-center gap-mds-8">
    <SmallSearchExample wrapperClassName="w-full sm:w-auto sm:min-w-56 sm:flex-1" />
    <OptionPickerExample />
    <Button type="button" variant="field" size="sm" className="w-full sm:w-[180px]">
      <CalendarDays className="size-4 shrink-0 text-mds-text-muted" aria-hidden="true" />
      <span className="grow truncate text-left">9 grudnia 2026</span>
    </Button>
  </div>
);

export const InputsSection = () => (
  <div className="flex flex-col gap-y-mds-64">
    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Stany"
        description="Tło --mds-color-bg-field, obramowanie --mds-color-border-strong (3:1). Hover je przyciemnia, fokus zmienia na Primary 700 organizacji i pogrubia do 2 px, błąd na --mds-color-border-error."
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
        heading="Wyszukiwarka"
        description="SearchInput: pole tekstowe z lupą po lewej. Z clearable pokazuje X do czyszczenia, gdy coś jest wpisane. Placeholder domyślnie „Szukaj...”."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-3">
        <ComponentExample
          label="Pusta"
          code="<SearchInput value={…} onChange={…} clearable />"
          previewClassName="items-start"
        >
          <SearchExample wrapperClassName="w-full" />
        </ComponentExample>
        <ComponentExample
          label="Z tekstem"
          code="<SearchInput value={…} onChange={…} clearable />"
          description="X czyści pole."
          previewClassName="items-start"
        >
          <SearchExample defaultValue="Bezpieczeństwo" wrapperClassName="w-full" />
        </ComponentExample>
        <ComponentExample
          label="Mała"
          code='<SearchInput fieldSize="sm" … />'
          description="W paskach filtrów nad tabelami."
          previewClassName="items-start"
        >
          <SearchExample fieldSize="sm" wrapperClassName="w-full" />
        </ComponentExample>
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Mały rozmiar"
        description="Do pasków filtrów i gęstych toolbarów: 40 px wysokości jak domyślny przycisk, 12 px odstępu po bokach, tekst 14 px. Ten sam radius, tło i stany co duże pole."
      />
      <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-3">
        <ComponentExample
          label="Pasek filtrów"
          code={
            '<SearchInput fieldSize="sm" />\n<OptionPicker … />\n<Button variant="field" size="sm">…</Button>'
          }
          description="Wyszukiwarka, picker i data obok siebie mają tę samą wysokość. Tak wygląda dziennik zdarzeń."
          className="md:col-span-3"
          previewClassName="items-start"
        >
          <SmallFieldsRow />
        </ComponentExample>
        <ComponentExample
          label="Input"
          code='<Input fieldSize="sm" />  // SearchInput przekazuje fieldSize dalej'
          previewClassName="items-start"
        >
          <SmallSearchExample wrapperClassName="w-full" />
        </ComponentExample>
        <ComponentExample
          label="Select"
          code='<SelectTrigger size="sm" />'
          previewClassName="items-start"
        >
          <SelectSmallExample />
        </ComponentExample>
        <ComponentExample
          label="Data"
          code='<Button variant="field" size="sm" />'
          description="OptionPicker ma zawsze mały rozmiar."
          previewClassName="items-start"
        >
          <Button type="button" variant="field" size="sm" className="w-full">
            <CalendarDays className="size-4 shrink-0 text-mds-text-muted" aria-hidden="true" />
            <span className="grow truncate text-left text-mds-text-placeholder">Od</span>
          </Button>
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
