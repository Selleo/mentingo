# Kreatory AI · założenia produktowe dla PM i Design

[Plan wdrożenia](implementation.md) · [Przypadki brzegowe](edge-cases.md)

## Podgląd podczas generowania

Od pierwszej tury użytkownik obserwuje powstawanie szkicu. Gdy AI przygotuje pierwszą kompetencję, jej karta od razu pojawia się w katalogu roboczym. Druga i trzecia dochodzą kolejno. Gdy powstają profile stanowisk, pojawiają się w tym samym widoku i stopniowo wypełniają wymaganiami. Użytkownik może już oglądać gotowe elementy, podczas gdy AI nadal pracuje nad pozostałymi. W Automatyzacjach w ten sam sposób pojawiają się kroki workflow i powstająca treść maila. Kolejne polecenia i ręczne poprawki rozwijają ten sam widoczny szkic. Dopiero końcowe **Zastosuj** zapisuje wybrany zestaw do konfiguracji organizacji w jednej transakcji.

Kryterium dla prototypu: zatrzymać generację po trzeciej kompetencji i przed pierwszym profilem. Użytkownik widzi trzy kompetencje, może rozwinąć ich szczegóły i rozpoznaje, że generowanie nadal trwa. Katalog organizacji zmienia się dopiero po zatwierdzeniu.

### Automatyzacja powstaje na ekranie

W scenariuszu powitania nowej osoby użytkownik widzi najpierw wyzwalacz „Dodano do grupy”, potem połączony z nim warunek „Grupa to Magazyn”, a na gałęzi „Tak” akcję „Wyślij mail”. W trakcie tworzenia wiadomości przy tym kroku pojawia się podgląd: najpierw temat, potem kolejne fragmenty treści.

Do prototypu proponujemy subtelny kursor AI z etykietą przy aktualnie opracowywanym elemencie. Gdy AI przechodzi z grafu do maila, znacznik pojawia się przy edytowanym polu. Użytkownik może w tym czasie oglądać inną gałąź lub fragment wiadomości. Własny fokus, pozycja przewijania i powiększenie grafu pozostają pod jego kontrolą. Przy ograniczonym ruchu wystarczy statyczny znacznik. Wygląd kursora i sposób otwierania podglądu maila ustalimy z designerką.

### AI pracuje w obecnym interfejsie Mentingo

Po przejściu z Asystenta użytkownik trafia do istniejącego obszaru produktu. Kompetencje pojawiają się w katalogu, a tworzone profile na liście profili. Po otwarciu pozycji użytkownik widzi dopisywane poziomy, warunki i wymagania w zwykłym edytorze. Znacznik AI wskazuje aktualnie zmieniane pole. Typowy przykład to obserwowanie, jak w profilu Lidera zmiany pojawia się wymagany poziom przyjęcia dostawy, i ręczna korekta tego samego pola. Excel ma krok potwierdzenia mapowania w kontekście importu. Po akceptacji wyniki pojawiają się w obecnych widokach konfiguracji.

Analogicznie graf rośnie na obecnym canvasie Automatyzacji, a temat i treść pojawiają się w istniejącym edytorze szablonu. Dodatki do tych ekranów obejmują rozmowę, oznaczenie szkicu, znacznik AI, pytania i końcowy przegląd. Użytkownik sam decyduje, który element otworzyć. Scenariusz odbioru powinien pokazać generowanie i ręczną korektę w tych samych komponentach, których używa dziś administrator.

## Obietnica produktu

Administrator może opisać cel, zobaczyć edytowalny szkic i iterować, aż będzie gotów zastosować konkretny zestaw zmian. Kompetencje skracają przejście od dokumentów HR do spójnych profili i wymagań. Automatyzacje skracają przejście od pomysłu na powiadomienie do przetestowanego workflow z treścią maila.

## Uzgodnione doświadczenie

1. **Start.** Użytkownik może rozpocząć w docelowym obszarze lub w Asystencie AI. Gdy zaczyna w Asystencie, CTA otwiera właściwy kreator z kontekstem rozmowy i edytowalnym briefem. CTA związane z plikami otwiera sekcję źródeł. Załączniki dodaje się w kreatorze, a generowanie zaczyna się po decyzji użytkownika. Asystent pozostaje tekstowy.
2. **Iteracja.** Czat i natywny interfejs korzystają z jednego szkicu. Admin może sam zmienić dowolne edytowalne pole albo poprosić AI o szerszą zmianę. Pytania o konkretny kurs, weryfikatora czy mapowanie pojawiają się przy właściwym fragmencie szkicu. Kolejna tura korzysta z ręcznych poprawek.
3. **Przegląd.** Przed zapisem użytkownik widzi różnicę względem obecnej konfiguracji, problemy oraz konsekwencje. Trwałe usunięcie w Kompetencjach ma osobne potwierdzenie z opisem skutków.
4. **Zapis.** Wszystkie zatwierdzone zmiany zapisują się razem. Jeśli pojawi się błąd, szkic zostaje. Użytkownik może poprawić operację lub jawnie ją pominąć wraz z zależnymi zmianami, zobaczyć nowy podgląd i zatwierdzić pozostałe zmiany.
5. **Powrót.** Rozmowa, pliki i szkic są prywatne dla autora. Po zastosowaniu inni uprawnieni administratorzy widzą wynik w dotychczasowych widokach Mentingo.

## Kompetencje

- Kreator tworzy, edytuje i może proponować usunięcie konfiguracji katalogu i profili, w tym kategorii, kompetencji, poziomów, sposobów potwierdzenia i ustawień modułu objętych jego uprawnieniami. Może projektować kilka współzależnych profili w jednej sesji. Przypisania profili pracownikom, ocena dowodów, uznanie kompetencji i indywidualne nadpisania należą do obecnych ścieżek na poziomie osoby.
- AI może użyć rozmowy, katalogu i dokumentów. Opcjonalny research jak w Kursach pozwala oprzeć propozycję na publicznych źródłach. Przy wymaganiu widać źródło lub oznaczenie, że jest to sugestia AI.
- Macierze Excel wchodzą do pierwszej wersji. Admin potwierdza, jak arkusz mapuje role, kompetencje, poziomy i puste komórki, a potem edytuje wynik w tym samym szkicu. Domyślna interpretacja pustej komórki przy edycji zachowuje obecne wymaganie.
- Nowego lub zmienionego weryfikatora administrator wybiera lub jawnie potwierdza. Przy niezmienionym warunku kreator zachowuje obecnych weryfikatorów.
- Przed zapisem podgląd pokazuje zbiorczy wpływ na spełnienie wymagań pracowników. Osoba z kilkoma profilami jest liczona raz w sumie osób objętych zmianą i oceniana z uwzględnieniem wszystkich przypisanych profili. Szczegóły indywidualne pozostają w obecnych widokach i uprawnieniach. [Jak działają Kompetencje](../../specs/competencies-business-spec.md)

## Automatyzacje

- Jedna sesja tworzy lub edytuje jedno workflow oraz powiązane szablony. Jeśli brief dotyczy kilku reguł, kreator pokazuje podział i pozwala rozpocząć kolejną sesję z odpowiednim kontekstem.
- Kreator układa workflow z obsługiwanych zdarzeń, warunków i akcji. Może użyć istniejącego szablonu albo przygotować temat, treść i mapowanie zmiennych. Obowiązują bieżące uprawnienia do workflow i szablonów.
- Jeśli szablon obsługuje kilka workflow, domyślną propozycją jest kopia. Edycja wspólnego szablonu pokazuje pozostałe reguły, które go używają. Podgląd i symulacja obejmują proponowaną wiadomość oraz odbiorcę.
- Użytkownik rozróżnia zapis szkicu, zastosowanie do działającej konfiguracji i włączenie nowej reguły. Rekomendacja do makiet to domyślny zapis nowej reguły jako nieaktywnej z osobną jawną akcją włączenia. [Jak działają Automatyzacje](../../specs/automations-business-spec.md)

## Scenariusze do przejścia z designerką

| Scenariusz                              | Co trzeba zobaczyć w prototypie                                                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import trzech ról przez Asystenta       | CTA z briefem, dodanie pliku, interpretacja macierzy, porównanie wymagań ról, ręczna korekta poziomu, potwierdzenie weryfikatora i podgląd skutków. |
| Zmiana działającej automatyzacji        | Przed i po dla zdarzenia, warunków i odbiorców, podgląd maila, wybór kopii lub edycji wspólnego szablonu, symulacja i jawne zastosowanie.           |
| Trwałe usunięcie i problem przy zapisie | Zakres utraty historii i dokumentów, osobne potwierdzenie usunięcia, widoczny powód problemu, pominięcie zmiany z zależnościami i ponowny przegląd. |

Do zaprojektowania pozostają układ rozmowy i szkicu na małych ekranach, miejsce pytań blokujących, przejście od edycji do porównania przed i po oraz czytelne stany wczytywania pliku, symulacji i ponownego zatwierdzenia. Dobrze zacząć od przykładów z rzeczywistych, zanonimizowanych macierzy i workflow klienta.

## Jak ocenić pierwszą wersję

W pilocie sprawdzić czas do pierwszego użytecznego szkicu, liczbę ręcznych poprawek, porzucenia po CTA i przed zapisem oraz to, czy użytkownicy poprawnie rozumieją wpływ na pracowników albo odbiorców maili. Progi i próbkę ustalić po pierwszych obserwacjach.

## Wejście do kreatora i praca przy otwartym szkicu

Na liście Automatyzacji i w tabeli Kursów użytkownik wybiera sposób tworzenia przed otwarciem edytora. Gdy integracja i uprawnienia pozwalają generować, główną akcją jest **Utwórz z AI**, a akcja ręczna ma obrys. Bez dostępu do AI główną akcją pozostaje tworzenie ręczne. W Kompetencjach przycisk otwiera tę samą szufladę z poziomu przeglądu.

W Asystencie jedna karta nazywa docelowy kreator i informuje o przekazaniu rozmowy. Spinacz otwiera go z dostępem do załączników. Historia aż do wybranej wiadomości towarzyszy szkicowi po odświeżeniu. Przy wejściu bezpośrednio z listy rozmowa zaczyna się od zera.

Szuflada korzysta z kompozytora kursów. Podczas generowania zsuwa się, a na środku pozostaje pole następnej wiadomości. Wskaźnik AI pokazuje zmieniany element, a **Przejmij kontrolę** zatrzymuje dalsze zapisy AI w bieżącej turze. E-mail w grafie pokazuje osobno nazwę szablonu, temat i sformatowaną treść. Rewizja i atomowe zastosowanie pozostają oddzielnymi decyzjami administratora.

Wybór wzorca opiera się na dwóch obserwacjach. Zapier pozwala opisać nowy workflow z poziomu edytora i dopracować go w rozmowie. Notion umieszcza akcję edycji przy wybranej treści. W Mentingo pierwsze podejście odpowiada wejściu **Utwórz z AI**, a drugie pracy przy otwartym rekordzie. [Zapier Copilot](https://help.zapier.com/hc/en-us/articles/15703650952077-Use-the-power-of-AI-to-generate-Zaps) · [Notion AI](https://www.notion.com/help/guides/notion-ai-for-docs)
