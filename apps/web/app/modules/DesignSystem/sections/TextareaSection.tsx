import { useId } from "react";

import { FormValidationError } from "~/components/ui/form-validation-error";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type TextareaExampleProps = {
  label: string;
  placeholder?: string;
  defaultValue?: string;
  disabled?: boolean;
  error?: string;
  rows?: number;
};

const TextareaExample = ({
  label,
  placeholder,
  defaultValue,
  disabled,
  error,
  rows,
}: TextareaExampleProps) => {
  const textareaId = useId();
  const errorId = useId();

  return (
    <div className="flex w-full flex-col gap-y-mds-8">
      <Label htmlFor={textareaId}>{label}</Label>
      <Textarea
        id={textareaId}
        rows={rows}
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

export const TextareaSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Stany"
      description="Ten sam wygląd co Input (designSystemFieldClassName), minimum 80 px wysokości. Użytkownik może zmienić wysokość, przeciągając róg."
    />
    <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
      <ComponentExample
        label="Pusty"
        code={'<Label htmlFor="opis">Opis</Label>\n<Textarea id="opis" placeholder="…" />'}
        previewClassName="items-start"
      >
        <TextareaExample label="Opis kursu" placeholder="Czego nauczy się uczestnik?" />
      </ComponentExample>
      <ComponentExample
        label="Wypełniony"
        code='<Textarea rows={4} defaultValue="…" />'
        description="rows ustawia startową wysokość."
        previewClassName="items-start"
      >
        <TextareaExample
          label="Opis kursu"
          rows={4}
          defaultValue="Kurs pokazuje, jak rozpoznać phishing, bezpiecznie pracować z danymi klientów i zgłaszać incydenty."
        />
      </ComponentExample>
      <ComponentExample
        label="Błąd"
        code={'<Textarea aria-invalid aria-describedby="…" />\n<FormValidationError message="…" />'}
        previewClassName="items-start"
      >
        <TextareaExample label="Uzasadnienie" error="Uzasadnienie jest wymagane." />
      </ComponentExample>
      <ComponentExample
        label="Wyłączony"
        code="<Textarea disabled />"
        previewClassName="items-start"
      >
        <TextareaExample
          label="Notatka prowadzącego"
          defaultValue="Dostępna po zakończeniu szkolenia."
          disabled
        />
      </ComponentExample>
    </ul>
  </section>
);
