import { BookOpen, Trophy } from "lucide-react";

import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  DashboardWidgetCard,
  DashboardWidgetContent,
  DashboardWidgetFooter,
  DashboardWidgetHeader,
} from "~/modules/Dashboard/Home/components/WidgetCard";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

const WIDGET_EXAMPLE_TITLE = "Kontynuuj naukę";

export const CardsSection = () => (
  <div className="flex flex-col gap-y-mds-64">
    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Card"
        description="Ogólna karta z app/components/ui: nagłówek, treść i stopka. rounded-mds-card (12 px), tło --card, obramowanie --border, shadow-sm."
      />
      <ul className="grid grid-cols-1 gap-mds-16 lg:grid-cols-2">
        <ComponentExample
          label="Card z nagłówkiem, treścią i stopką"
          code={
            "<Card>\n  <CardHeader>\n    <CardTitle />\n    <CardDescription />\n  </CardHeader>\n  <CardContent />\n  <CardFooter />\n</Card>"
          }
          previewClassName="items-stretch"
        >
          <Card className="w-full max-w-sm">
            <CardHeader>
              <CardTitle className="h5">Ustawienia certyfikatu</CardTitle>
              <CardDescription>Certyfikat dostaje każdy, kto ukończy kurs.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="body-sm text-mds-text-body">Ważność: 12 miesięcy od daty ukończenia.</p>
            </CardContent>
            <CardFooter className="gap-x-mds-8">
              <Button size="sm">Zapisz</Button>
              <Button size="sm" variant="outline">
                Anuluj
              </Button>
            </CardFooter>
          </Card>
        </ComponentExample>
        <ComponentExample
          label="Card jako kafelek statystyki"
          code={'<Card className="p-mds-24">…</Card>'}
          description="Bez CardHeader, gdy karta pokazuje jedną liczbę."
          previewClassName="items-stretch"
        >
          <Card className="flex w-full max-w-xs items-center gap-x-mds-16 p-mds-24">
            <div className="flex size-mds-48 shrink-0 items-center justify-center rounded-mds-pill bg-primary-100 text-primary-700">
              <Trophy aria-hidden="true" className="size-mds-icon-md" />
            </div>
            <div className="flex flex-col">
              <span className="h3 text-mds-text">87%</span>
              <span className="body-sm text-mds-text-muted">Średni wynik quizów</span>
            </div>
          </Card>
        </ComponentExample>
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Karta widżetu"
        description="Kafle panelu głównego (DashboardWidgetCard): rounded-mds-card (12 px), obramowanie --mds-color-border, nagłówek bez linii z szarą ikoną 20 px i pogrubionym tytułem 16 px, boki 20 px (px-5)."
      />
      <ul className="grid grid-cols-1 gap-mds-16 lg:grid-cols-2">
        <ComponentExample
          label="DashboardWidgetCard"
          code={
            '<DashboardWidgetCard>\n  <DashboardWidgetHeader icon={…} title="…" />\n  <DashboardWidgetContent />\n  <DashboardWidgetFooter />\n</DashboardWidgetCard>'
          }
          previewClassName="items-stretch"
        >
          <div className="h-72 w-full max-w-sm">
            <DashboardWidgetCard>
              <DashboardWidgetHeader icon={BookOpen} title={WIDGET_EXAMPLE_TITLE} />
              <DashboardWidgetContent className="flex flex-col justify-center gap-y-mds-8 px-5 py-mds-24">
                <span className="body-base-md text-mds-text">Bezpieczeństwo informacji</span>
                <span className="body-sm text-mds-text-muted">Lekcja 4 z 12 · 35%</span>
              </DashboardWidgetContent>
              <DashboardWidgetFooter>Ostatnia aktywność: wczoraj</DashboardWidgetFooter>
            </DashboardWidgetCard>
          </div>
        </ComponentExample>
      </ul>
    </section>
  </div>
);
