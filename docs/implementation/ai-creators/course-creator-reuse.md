# Kreatory AI · reużycie i integracja z kreatorem Kursów

[Plan wdrożenia](implementation.md) · [Założenia produktowe](product.md) · [Założenia AI](ai.md)

Wzorzec stanowi obecny kreator Kursów z sesjami, źródłami, przeglądem i zatwierdzeniem propozycji. Współdzielimy zachowania potwierdzone w co najmniej dwóch ścieżkach i zachowujemy oddzielne kontrakty domenowe. Kursy pozostają pierwszym klientem wydzielanych elementów, z obsługą istniejących sesji i zdarzeń.

## Strumień generowanych elementów

Ze wzorca Kursów przejmujemy trwałe zdarzenia, kursor i odzyskiwanie snapshotu. Dla nowych kreatorów kontrakt musi przenosić także aktualizacje pojedynczych elementów podczas jednej aktywnej tury. Adapter Lumy publikuje powstające kompetencje, profile, kroki i treści. Web składa z nich na żywo aktualny szkic. Komunikat o postępie może mu towarzyszyć, ale użytkownik musi widzieć także wygenerowaną zawartość. Końcowy Apply wykorzystuje zamrożoną wersję zaakceptowanych zmian.

## Co bierzemy i jak to łączymy

| Element z Kursów | Sposób reużycia | Adaptacja domenowa |
| --- | --- | --- |
| Pole promptu, stan przesyłania, źródła, historia i pytania | W Web wydzielić części `AuthoringComposer` i obsługi wiadomości, które działają na wspólnych propsach i zdarzeniach sesji. Użyć w obecnym i nowych kreatorach. [Kompozytor](../../../apps/web/app/modules/CourseAuthoring/components/AuthoringComposer.tsx) | Kompetencje pokazują pliki i research, a Automatyzacje strukturę workflow, podgląd wiadomości i pytania o konfigurację. |
| Socket, kursory i odzyskiwanie snapshotu | Wydzielić projekcję uporządkowanych zdarzeń i mechanizm recovery po sprawdzeniu wspólnego kontraktu. Zachować autoryzację subskrypcji i snapshot po wykryciu luki. [Hook połączenia](../../../apps/web/app/modules/CourseAuthoring/hooks/useCourseAuthoringSocket.ts) | Projekcja rekordów i stan widoku pozostają domenowe. |
| Selekcja operacji, zależności i przegląd | Przejąć model akceptacji i pomijania wraz z zależnościami oraz wyświetlanie różnic. Współdzielić mechanizm selekcji i podstawowe komponenty. [Przegląd propozycji](../../../apps/web/app/modules/CourseAuthoring/components/ProposalReview.tsx) | Punktem integracji są istniejące listy i edytory Kompetencji, BuilderCanvas oraz EmailTemplateEditor. Renderują przyrostowy szkic w miejscu. Oba nowe kreatory zapisują ręczne poprawki szkicu. |
| Pobieranie ograniczonego kontekstu z Core | Użyć wzorca sesji powiązanej z aktorem i organizacją oraz typowanego żądania kontekstu. Rozszerzyć o konkretne odczyty dla nowych domen. [Most kontekstu](../../../apps/api/src/luma/course-authoring-context-bridge.service.ts) | Kompetencje pobierają zakres katalogu i zweryfikowane odnośniki. Automatyzacje pobierają workflow, katalog zdarzeń, dozwolonych odbiorców i szablony. |
| Źródła i publiczny research | W Lumie wydzielić mechanikę wyboru źródeł, zgód, pozyskiwania treści, cytowania i limitów tam, gdzie jej założenia są wspólne. | Kompetencje dodają mapowanie macierzy XLSX i cytaty do arkusza oraz reguły dowodowe. Kursy zachowują własną politykę jakości dydaktycznej i mediów. |
| Pytania, wznowienia i zapis wersji | Ponownie użyć kontraktu pytania i odpowiedzi, wzorca checkpointów, wersji propozycji, zdarzeń i odzyskiwania zadania. Pierwsze wydzielenie oprzeć o pytanie przy konkretnym polu. | Węzeł domenowy określa, co musi ustalić użytkownik i czy kryterium blokuje przegląd albo zapis. |
| Zamrożona propozycja, potwierdzenie zastosowania | Przejąć wiązanie przeglądanej wersji ze zgodą, rozpoznawanie konfliktu i status zastosowania. [Serwis zastosowania Kursów](../../../apps/api/src/luma/course-authoring-application.service.ts) | Kurs zapisuje Core, Kompetencje zapisuje plugin, a Automatyzacje zapisuje Core w transakcji obejmującej workflow i jego zatwierdzone zmiany szablonów. |

## Jak podzielić graf i stan

**Decyzja architektoniczna:** Luma utrzymuje trzy osobne definicje grafu dla Kursów, Kompetencji i Automatyzacji. Każda definiuje własne przejścia i importuje wspólne węzły z tych samych modułów. Przykładowo obsługa pytania i wznowienia oraz emisja przyrostowej zmiany szkicu mają po jednej implementacji i wspólne testy kontraktu. Domena dostarcza typ pytania, typ zmiany i reguły walidacji. Research mogą współdzielić Kursy i Kompetencje. W Web pierwsza działająca ścieżka używa istniejącego design systemu Mentingo i natywnych edytorów.

W repozytorium Luma obecny graf Kursów zaczyna się w `apps/api/src/app/core/authoring/graph.py`. Rozdziela routing, kontekst, research, generowanie, walidację, pytania i zapis. Implementacje masz w `apps/api/src/app/services/authoring/`. Osobne zadania lekcji i zasobów pozostają częścią procesu Kursów. [Specyfikacja kreatora Kursów](../../specs/course-authoring-business-spec.md)

**Wspólne kontrakty i funkcje** obejmują referencję sesji i wersję bazową, żądanie kontekstu, pytanie z miejscem wznowienia, wynik generowania, stan gotowości i publikację propozycji. Małe kontrakty rozdzielają komponenty od szczegółów domeny. Implementacje kontekstu, generatora i walidatora zależą od danych właściwej domeny. Zapis biznesowy pozostaje operacją po stronie właściciela domeny, uruchamianą po zatwierdzeniu.

**Rozsądny kandydat na podgraf** to przygotowanie propozycji, sprawdzenie i wyjście z pytaniem lub propozycją. Wydzielić go, kiedy Kursy i druga domena faktycznie korzystają z tych samych wejść i przejść. Przy innym stanie domenowym zastosować typowane wejście i wynik. Samą obsługę pytania, wersji i zdarzeń można współdzielić wcześniej nawet przy różnej topologii. [Podgrafy LangGraph](https://docs.langchain.com/oss/python/langgraph/use-subgraphs) · [Pytania i wznowienia](https://docs.langchain.com/oss/python/langgraph/interrupts)

| Domena | Przebieg generowania jednej tury |
| --- | --- |
| Kursy | Zachować istniejące przejścia, research, plan, zadania lekcji i mediów oraz przegląd spójności dydaktycznej. |
| Kompetencje | Rozwiązać zakres, dobrać źródła i dane katalogowe, opcjonalnie wykonać research, zaprojektować poziomy i profile, zwalidować propozycję i dopytać o brakujące wybory. Kolejna tura korzysta z zaakceptowanych ręcznych edycji. |
| Automatyzacje | Odczytać aktualne workflow i dozwolony katalog, zbudować propozycję workflow i treści, zwalidować ją i wystawić pytania lub wynik. Symulacja korzysta z Core. Krótka pętla współdzieli sesje, zdarzenia i wersje. |

Rozróżniamy trzy rodzaje stanu. Checkpoint pozwala wznowić zadanie. Zapisany szkic reprezentuje rozmowę i propozycję widoczną dla użytkownika. Katalog lub aktywne workflow odczytujemy z systemu domenowego. Oddzielenie tych odpowiedzialności pozwala zmieniać topologię grafu bez zmiany zachowania zapisu i umożliwia odzyskanie wyniku po utracie połączenia.

## Kroki integracji

1. Spisać istniejące kontrakty Kursów i przypadki regresji dla sesji, zdarzeń, źródeł oraz zatwierdzenia. Dopiąć nowe wejście przez CTA do obecnego kreatora.
2. Wydzielić kompozytor i pytanie z odpowiedzią na podstawie drugiego rzeczywistego użycia. Domenowe widoki rejestrować przez jawne typy i komponenty Web.
3. Dodać wspólne wersjonowanie oraz uporządkowany strumień zdarzeń w miejscach, gdzie zachowanie jest wspólne. W Lumie użyć tego samego mechanizmu powrotu do propozycji po przerwie.
4. Przy Kompetencjach wydzielić z Kursów kontrakt źródeł, zgodę na publiczny research i pochodzenie cytatu. Dodać osobne przetwarzanie arkuszy oraz dopasowanie katalogu. Zmierzyć trafność i koszt na przykładach organizacji.
5. Utrzymać dotychczasowe operacje Kursów, w tym odczyt sesji, typy operacji, automatyczny lub ręczny przebieg autorstwa i potwierdzanie zastosowania. Przed przeniesieniem kodu sprawdzić wprost regresje po wznowieniu, kolejność zdarzeń i możliwość kontynuacji wcześniej zapisanych sesji.

## Kod na gałęzi demonstracyjnej

W Lumie `core/authoring/graph_nodes.py` zawiera `question_node`. Importują go graf Kursów oraz grafy Kompetencji i Automatyzacji. Usuwa stare metadane pytania i zapisuje pochodzenie aktualnego pytania. W `services/creators/graph.py` funkcje `competency_graph` i `automation_graph` składają osobne grafy. Oba korzystają z jednego mechanizmu generowania, odczytu katalogu i strumieniowania zmian prywatnego szkicu. Graf Kompetencji dodaje krok researchu. Kursy zachowują własne zadania lekcji i mediów oraz kontrakt istniejących sesji.

W Core Web moduł `LiveCreators` obsługuje wspólny stan sesji, zaznaczenie zmian, podgląd wpływu, kursor i odzyskiwanie szkicu. Adaptery `competencyDraft.ts` i `automationDraft.ts` przekazują stan szkicu do zwykłych komponentów domenowych. Zmiana edytora grafu lub tabeli Kompetencji jest dzięki temu widoczna również w trybie tworzenia z AI.
