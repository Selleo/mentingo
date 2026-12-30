import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

const EXAMPLE_STUDENTS = [
  { id: "anna", name: "Anna Kowalska", email: "anna.kowalska@example.com", progress: "100%" },
  { id: "jan", name: "Jan Nowak", email: "jan.nowak@example.com", progress: "64%" },
  { id: "ola", name: "Ola Wiśniewska", email: "ola.wisniewska@example.com", progress: "12%" },
];

const TABLE_CARD_CLASS_NAME =
  "w-full overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface";

type ExampleTableProps = {
  selectedId?: string;
  isClickable?: boolean;
};

const ExampleTable = ({ selectedId, isClickable = false }: ExampleTableProps) => (
  <div className={TABLE_CARD_CLASS_NAME}>
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Imię i nazwisko</TableHead>
          <TableHead>E-mail</TableHead>
          <TableHead className="text-right">Postęp</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {EXAMPLE_STUDENTS.map((student) => (
          <TableRow
            key={student.id}
            data-state={student.id === selectedId ? "selected" : undefined}
            className={isClickable ? "cursor-pointer" : undefined}
          >
            <TableCell className="font-medium">{student.name}</TableCell>
            <TableCell className="text-mds-text-muted">{student.email}</TableCell>
            <TableCell className="text-right">{student.progress}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export const TableSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Warianty"
      description="Table z app/components/ui/table to tabela danych, np. zapisani studenci albo statystyki kursu. Stoi w białej karcie z zaokrąglonymi rogami i szarą ramką, razem z paginacją pod spodem. Wiersze po najechaniu jaśnieją do neutral-50, wiersz nagłówka się nie podświetla."
    />
    <ul className="grid grid-cols-1 gap-mds-16">
      <ComponentExample
        label="Podstawowa"
        code={
          '<div className="overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface">\n  <Table>\n    <TableHeader>\n      <TableRow className="hover:bg-transparent">…</TableRow>\n    </TableHeader>\n    <TableBody>…</TableBody>\n  </Table>\n  <Pagination className="border-t" … />\n</div>'
        }
        description="Karta tabeli na tle strony. Najedź na wiersz, żeby zobaczyć hover."
      >
        <ExampleTable />
      </ComponentExample>
      <ComponentExample
        label="Klikalne wiersze z zaznaczeniem"
        code={
          '<TableRow\n  data-state={isSelected && "selected"}\n  className="cursor-pointer"\n  onClick={…}\n/>'
        }
        description="Gdy wiersz otwiera szczegóły albo da się go zaznaczyć: kursor wskazujący, a zaznaczony wiersz ma stałe tło."
      >
        <ExampleTable selectedId="jan" isClickable />
      </ComponentExample>
    </ul>
  </section>
);
