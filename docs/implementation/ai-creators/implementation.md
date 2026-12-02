# Kreatory AI Kompetencji i Automatyzacji · plan wdrożenia

Status: plan do przeglądu produktowego i technicznego. Zakres zaakceptowany w rozmowie. Układ ekranów i część decyzji infrastrukturalnych pozostają otwarte.

[Założenia produktowe](product.md) · [Założenia AI](ai.md) · [Przypadki brzegowe](edge-cases.md) · [Reużycie kreatora Kursów](course-creator-reuse.md)

## Publikowanie szkicu w trakcie tury

Luma zapisuje przyrostowe zmiany szkicu i emituje je jeszcze w trakcie wykonywania zadania. Każdy element ma stabilne ID, typ, stan opracowania i numer wersji. Web wstawia lub aktualizuje element w natywnym widoku po każdym zdarzeniu. Zakończenie tury zamyka generowanie tej iteracji. Atomiczność biznesowa obowiązuje przy końcowym Apply.

Test integracyjny powinien wstrzymać generator po trzech kompetencjach, sprawdzić ich widoczność w Web przy nadal aktywnym zadaniu, wznowić generowanie profili i sprawdzić kolejne aktualizacje. Odczyt domenowy przed Apply zwraca poprzedni katalog. Po Apply zwraca cały zaakceptowany zestaw.

### Zdarzenia dla grafu i podglądu maila

Proponowany kontrakt strumienia rozróżnia utworzenie węzła, dodanie połączenia, aktualizację pola wiadomości i zakończenie pracy nad elementem. Węzły i połączenia mają stabilne ID, a połączenie staje się widoczne po rozpoznaniu obu końców. Częściowy workflow może chwilowo mieć otwartą gałąź. Walidację kompletności pokazać w momencie przeglądu. Kolejne fragmenty wiadomości aktualizują szkic tematu lub treści z zachowaniem kolejności i wersji.

Web może wyprowadzać położenie znacznika AI z identyfikatora aktualnie opracowywanego węzła i pola. Po zakończeniu, przerwaniu lub błędzie znacznik znika. Test UI powinien wstrzymać generowanie po dodaniu warunku, a następnie w trakcie pisania maila. W obu momentach sprawdzić widoczność częściowego wyniku oraz utrzymanie fokusu użytkownika na osobno wybranym elemencie.

## Cel i zakres

Administrator zaczyna w Asystencie AI albo w docelowym obszarze, pracuje na edytowalnym szkicu i zatwierdza dokładnie obejrzany zestaw zmian. Kompetencje obsługują kilka profili i wspólny katalog. Automatyzacje obsługują jedno workflow na sesję oraz powiązane szablony maili. Każdy kreator ma własne operacje domenowe i uprawnienia. Sesje są prywatne. Zakres pierwszej wersji obejmuje Excel i opcjonalny research w Kompetencjach.

## Punkt wyjścia w kodzie

| Obszar                   | Stan sprawdzony w lokalnych referencjach                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Asystent AI              | Kontrakt wysłania wiadomości zawiera tekst i język. Potrzebuje typowanej akcji otwarcia kreatora i serwerowego przekazania kontekstu. [Schemat Asystenta](../../../apps/api/src/assistant/schemas/assistant.schema.ts)                                                                                                                                                                                                                                                  |
| Kompetencje w Core       | Istnieją listy kategorii, katalogu i profili z filtrami oraz odczyt rewizji, warunków, kursów i opcji osób. Obecny endpoint wykonuje pojedynczą komendę. [Kontroler](../../../apps/api/src/competencies/competencies.controller.ts)                                                                                                                                                                                                                                     |
| Plugin Kompetencji       | Serwis stosuje jedną komendę w transakcji z aktualizacją statusów i audytem. Potrzebuje operacji podglądu i atomowego zapisu zestawu. Szczegóły kontraktu rejestracji źródeł i plików projektujemy osobno od załączników dowodowych pracowników.                                                                                                                                                                                                                        |
| Automatyzacje i szablony | Core ma natywny edytor, katalog zdarzeń, walidację, symulację oraz operacje szkicu, zastosowania i aktywacji. Serwisy workflow i szablonów mają własne granice transakcji. Wspólny zapis wymaga współdzielonego kontekstu transakcji i testu rollbacku przez oba moduły. [Automatyzacje](../../../apps/api/src/automations/services/automation-management.service.ts) · [Szablony](../../../apps/api/src/email-templates/services/email-template-management.service.ts) |

Podstawa rozpoznania: lokalne referencje Core `origin/staging` `11eaaf2b6`, Luma `0a55af8` i plugin `origin/main` `18931d9`. Przed implementacją należy sprawdzić aktualne wersje SDK i zgodność kontraktów profili między Core a pluginem. Stan wdrożony wymaga osobnego sprawdzenia.

### API Kompetencji a czynności kreatora

Core udostępnia odczyty kategorii, kompetencji i profili oraz opcje kursów i kandydatów na weryfikatorów. Komendy obejmują tworzenie, edycję i usuwanie kategorii, kompetencji i profili oraz konfigurację horyzontu ostrzeżeń o wygaśnięciu. Poziomy i warunki są polami definicji kompetencji, a wymagane poziomy są polami profilu. Przy częściowej edycji złożyć pełną definicję ze zweryfikowanej rewizji, zachowując identyfikatory oraz pola spoza zakresu zmiany. [Schemat komend](../../../apps/api/src/competencies/schemas/competencies.schema.ts)

Znacznik AI jest zakotwiczony w wierszu obecnego katalogu lub polu istniejącego edytora profilu, poziomu albo warunku. Luma publikuje przyrostowe dane szkicu. Core udostępnia kreatorowi odczyty z uprawnieniami autora oraz zamknięty zbiór dozwolonych operacji konfiguracyjnych. Komendy dotyczące pracowników są poza tym zbiorem. Natywne zapisy pluginu są wykonywane dopiero przez końcowy apply zestawu. W integracji trzeba dodać symulację skutków propozycji i zapis całego zestawu z deduplikacją ponowień. Obecny endpoint macierzy opisuje bieżący stan.

## Własność danych i operacji

| Warstwa            | Odpowiedzialność                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web                | Obecne widoki katalogu, profili, grafu i szablonów z trybem szkicu. Rozmowa i przegląd są osadzone w tych widokach. Bieżące poprawki, selektory, diff, wynik symulacji i potwierdzenia.                        |
| Core               | Autoryzacja aktywnego użytkownika i organizacji, CTA, przekazanie kontekstu, wiązanie sesji, dostarczenie uprawnionych danych do Lumy, zlecenie zapisu i status. Własność natywnych Automatyzacji i szablonów. |
| Luma               | Historia sesji kreatora, materiały wybrane do pracy, przetwarzanie źródeł, grafy i checkpointy zadań, wersje szkiców i zamrożone propozycje, pytania, zdarzenia i uzasadnienia.                                |
| Plugin Kompetencji | Katalog i profile, rewizje, walidacja domenowa, statusy pracowników, symulacja wpływu, transakcja zestawu i trwały wynik operacji zapisu.                                                                      |

Core reautoryzuje aktora i sprawdza dostępność funkcji przy otwarciu, wykonaniu odczytów lub zadań w tle, podglądzie oraz zapisie. Luma dostaje ograniczony kontekst z Core. Zapis domenowy następuje po jawnej akcji użytkownika w Core. Automatyzacje wymagają `AUTOMATION_MANAGE`, a operacje na szablonach także `EMAIL_TEMPLATE_MANAGE`. Dostęp do kreatora Kompetencji wymaga `COMPETENCIES_MANAGE` oraz obowiązujących warunków dostępu do modułu i pluginu.

W trybie AI te same komponenty listy, formularza i grafu czytają wersjonowany szkic. Adapter edycji kieruje ręczne zmiany i autosave do prywatnej sesji. Zwykła edycja nadal korzysta z istniejących mutacji. Test integracyjny otwiera istniejący ekran, obserwuje zmiany AI, ręcznie poprawia to samo pole i sprawdza brak zapisu domenowego przed Apply.

## Handoff, sesja i kontrakty

1. Asystent emituje typowaną akcję z domeną, briefem i referencją do autoryzowanego kontekstu rozmowy. Core wyznacza trasę i zapisuje powiązanie z aktorem. URL niesie identyfikator, a kontekst trafia przez API. Ponowienie tego samego otwarcia zwraca tę samą sesję. Bezpośrednie wejście do kreatora może zacząć z pustym briefem lub wskazanym rekordem.
2. Przed pierwszą generacją użytkownik widzi brief i opcjonalne źródła. Web wysyła poprawki ręczne i polecenia AI z oczekiwaną wersją szkicu. Obie ścieżki zapisują nową wersję. Wyświetlany szkic ma jeden autorytatywny stan po stronie Lumy.
3. Propozycja zawiera wersję, operacje domenowe ze stabilnymi identyfikatorami, zależności, identyfikatory i rewizje edytowanych rekordów, pytania, źródła i uzasadnienia. Nowe obiekty mogą mieć lokalne referencje propozycji, które właściciel danych mapuje na natywne identyfikatory w transakcji.
4. Podgląd wiąże zestaw wybranych operacji i potwierdzeń z wersją propozycji i używanymi danymi domenowymi. Zmiana wyboru, szkicu albo istotnych danych unieważnia stary podgląd. Przy zapisie Core sprawdza zgodność z obejrzanym zakresem. Domena w swojej transakcji sprawdza aktualne rewizje i warunki walidacji.
5. Identyfikator zastosowania wiąże się z niezmienną treścią zatwierdzenia. Powtórzenie zwraca zapisany wynik. Właściciel danych zapisuje wynik w tej samej transakcji co mutacje i audyt. Przy awarii komunikacji Core odzyskuje wynik i dopiero wtedy odświeża natywne dane oraz informuje Lumę. W Kompetencjach Core i plugin komunikują się przez API z odzyskiwalnym potwierdzeniem zapisu.
6. Zdarzenia sesji mają kolejność i identyfikują wersję szkicu. Web odzyskuje brakujące zdarzenia lub aktualny snapshot po przerwie, korzystając z wzorców Kursów. Bieżąca propozycja w widoku odpowiada danym zapisanym po stronie serwera.

Roboczy kontrakt API obejmuje otwarcie lub wznowienie sesji, snapshot, historię rozmowy i zdarzenia, dodanie źródła, polecenie AI lub ręczną edycję, odpowiedź na pytanie, podgląd, zatwierdzenie i status. Dokładne nazwy tras i operacji ustalimy po przeglądzie istniejących kontraktów i komponentów. W Web rejestrować chronione wejścia obok Kursów, Kompetencji i Automatyzacji w `apps/web/routes.ts` oraz `routeAccessConfig.ts`. Włączyć dostęp także z istniejących ekranów tworzenia i edycji.

## Kolejność wdrożenia

- [ ] **Sprawdzenie granic zapisu.** Zweryfikować transakcję obejmującą zapis i zastosowanie workflow oraz szablonów w Core, kolejność pobierania blokad, reguły publikacji i obsługę zdarzeń przez outbox. W pluginie zweryfikować koszt symulacji wieloprofilowej oraz możliwość ponownego użycia walidacji, przeliczeń i audytu w transakcji zestawu.
- [ ] **Kontrakty aplikacyjne.** Zdefiniować TypeBox i kontrakty SDK dla sesji, kontekstu, propozycji, podglądu i wyniku zapisu. Po zmianach API użyć `pnpm generate:client` oraz istniejącego procesu aktualizacji SDK i generowania migracji.
- [ ] **Handoff i wspólna infrastruktura.** Dodać typowaną akcję Asystenta, prywatne sesje, wersje propozycji, pytania i zdarzenia. Wpiąć obecne wejście Kursów w przekazanie briefu. Zachować zgodność dotychczasowych sesji.
- [ ] **Automatyzacje.** Dodać generowanie i edycję jednego workflow oraz szablonów. Walidować zdarzenia, warunki, odbiorców, treści i mapowania. Rozszerzyć symulację o treść proponowanych szablonów. Zastosować wzajemnie zależne zmiany w jednej transakcji Core z dotychczasowymi kontrolami cyklu życia.
- [ ] **Kompetencje.** Dodać pobieranie wybranego kontekstu katalogu, odczyt dokumentów i macierzy XLSX, research oraz propozycje dla kilku profili. Rozszerzyć plugin o podgląd wpływu i transakcyjny apply. Jeżeli podgląd jest kosztowny, uruchamiać go w tle na żądanie z identyfikatorem wersji i widocznym stanem.
- [ ] **Przegląd i UI.** Włączyć natywne edytory, pytania przy polach, podgląd zmian, potwierdzanie weryfikatorów i usunięć oraz świadome pomijanie operacji. Po potwierdzonym zapisie odświeżyć istniejące zapytania domenowe.
- [ ] **Dokumentacja i wdrożenie.** Po zmianie produktu zaktualizować odpowiednie business spece oraz katalog i grupy nagrań self-onboardingu zgodnie z `AGENTS.md`. Uzgodnić kolejność wydań pluginu, SDK, Lumy, Core i Web na podstawie kompatybilności nowych kontraktów.

## Walidacja wdrożenia

- **Testy domenowe i integracyjne.** Awaria środkowej operacji, rewizja zmieniona po podglądzie, kolizja blokad i równoległy zapis, brak uprawnień, izolacja organizacji, utrata odpowiedzi po commicie, ponowienie zapisu oraz zgodność wyników symulacji z zapisem na tych samych danych. Zweryfikować atomowość w rzeczywistym silniku pluginu i bazie Core.
- **Testy Web.** Handoff i powrót do szkicu, dodanie pliku, mapowanie Excela, pytania przy polach, ręczna edycja podczas generowania, odtworzenie po reconnect, podgląd i zapis po świadomym pominięciu.
- **Testy AI.** Dodać wersjonowane scenariusze i oczekiwane zachowania. Uruchomić `pnpm test:ai:regression` i najwęższe testy produktu. Próby z modelem i autoryzowaną aplikacją wykonać osobno według [runbooka](../../langfuse/core-evaluation-runbook.md), gdy są dostępne wymagane usługi, uprawnienia oraz izolowane dane.
- **Weryfikacja produktu.** Przejść trzy scenariusze z [założeń produktowych](product.md) i sprawdzić, czy użytkownik przewiduje skutek zapisu bez pomocy prowadzącego.

## Uruchomienie gałęzi z projektantką

Core i Web uruchamia się z gałęzi `jh_feat_live_ai_creators` opartej na `staging`. Luma i jej worker wymagają migracji Alembic `e2210live`. Plugin Kompetencji musi obsługiwać podgląd, zapis zestawu operacji i odczyt potwierdzenia zapisu. Organizacja testowa potrzebuje skonfigurowanego połączenia z Lumą, profilu modelu i aktywnej integracji Kompetencji. Administrator wchodzi przez **Kompetencje → Konfiguracja**, edytor Automatyzacji lub akcję w Asystencie. Załącznik dodaje się w kreatorze.

Core instaluje dwie lokalne paczki z `apps/api/vendor` przez `pnpm install --frozen-lockfile`. Są to artefakty dystrybucyjne SDK z osobnych repozytoriów. Kod źródłowy SDK Lumy znajduje się w `mentingo-ui/apps/luma-sdk` w commitach `642842a` i `b0c63af`, a SDK Kompetencji w `mentingo-plugins/packages/competencies` w commicie `72e2667`. Paczkę Lumy rozróżnia nazwa pliku i suma kontrolna w lockfile. Przy wydaniu należy opublikować wersje z tych zmian w normalnym procesie wydawania SDK, zastąpić referencje plikowe wersjami rejestrowymi i usunąć paczki oraz ich kopiowanie z Dockerfile. Gałąź demonstracyjna działa przed publikacją.

### Przebieg weryfikacji

- W Chromium zaobserwowano pojawianie się kompetencji, warunku, akcji i kolejnych fragmentów e-maila podczas generowania. Edycja ręczna, odświeżenie zakładki i jawne pominięcie pozycji działały w natywnych widokach. Test integracji korzystał z kontrolowanego providera strumieniowego.
- Plik XLSX wymagał mapowania kolumn przed generowaniem. Odświeżenie przywróciło potwierdzone mapowanie. Akcja kursowa przeniosła brief i źródło z wcześniejszymi ustaleniami do dotychczasowego kreatora.
- Weryfikacja transakcji na osobnej bazie PostgreSQL objęła wymuszony błąd zapisu workflow po utworzeniu szablonu. Po błędzie baza zawierała zero workflow, szablonów i potwierdzeń odpowiadających żądaniu. Powtórzenie udane oraz ponowna dostawa tego samego żądania pozostawiły po jednym rekordzie każdego rodzaju.
- Osobne wywołania HTTP sprawdziły zapis kopii szablonu, podgląd użyć współdzielonego szablonu, odmowę zapisu bez potwierdzenia, odrzucenie nieaktualnej rewizji, odrzucenie zmienionego tokenu podglądu i odmowę dostępu do sesji z konta ucznia.
- Zestaw Core `core/assistant-creator-handoff/v1` obejmuje przekazanie do trzech kreatorów i prośby, przy których asystent ma odpowiedzieć bez akcji. Zestaw Lumy `regression/luma/live-creators/v1` obejmuje strumień kompetencji i profilu, graf z e-mailem, mapowanie arkusza, nakładające się edycje oraz przerwane generowanie. Instrukcje uruchomienia opisują [macierz testów Core](../../langfuse/core-test-case-matrix.md) i ADR kreatorów w repozytorium Lumy.

### Mission Control i weryfikacja z OpenAI

Panel Mission Control i API Kompetencji uruchamia ten sam serwer z `mentingo-plugins/apps/platform`. Po zbudowaniu platformy proces `node dist/server/main.js` obsługuje panel pod `/control/` i SDK pod `/competencies`. Przy ponownym uruchomieniu trzeba zachować `DATA_DIR`, identyfikator tenanta Core i klucz ograniczony do Kompetencji. Konto operatora panelu jest osobne od konta administratora Mentingo. Instrukcje ustawienia środowiska i utworzenia operatora zawiera sekcja Mission Control w README repozytorium pluginów.

W teście z OpenAI administrator doprecyzował w rozmowie, że potrzebuje osobnej pozycji mimo podobnej kompetencji w katalogu. Zobaczył nową kompetencję, dwa poziomy i powiązany profil w prywatnym szkicu, sprawdził wpływ i zatwierdził zapis. Po przeładowaniu zwykłych widoków oraz ponownym uruchomieniu pełnego serwera platformy Core odczytał z pluginu kompetencję i profil w wersji 1. Dla automatyzacji druga instrukcja zmieniła wyłącznie temat wiadomości. Oba podglądy workflow przeszły walidację Core.

Zapis automatyzacji zwrócił potwierdzenie. Ponowienie tego samego żądania zwróciło identyczny wynik. Ponowny odczyt workflow potwierdził obecność zapisanych kroków. W sześciu scenariuszach przekazania z rzeczywistym OpenAI utrwalone wiadomości zawierały trzy oczekiwane akcje (kurs, kompetencje, automatyzacja), a trzy pozostałe nie miały akcji. Przypadek pytania o instrukcję sprawdził poprawny routing. Lokalna biblioteka pomocy była niedostępna, więc odpowiedź poinformowała o ograniczeniu i pominęła wyjaśnienie wyzwalacza.

### Kontrola nad generowaniem i przekazanie rozmowy

Komenda `stop` należy do publicznego SDK Lumy oraz do kontraktu Core. Po przejęciu kontroli zapisane elementy pozostają w szkicu, a kolejne zdarzenia zatrzymanej tury tracą prawo do zapisu. Ponowienie tej samej komendy jest idempotentne. Wywołanie modelu, które już trwa, może jeszcze odbierać dane od dostawcy. Zatrzymanie dotyczy zapisu do szkicu.

Core sprawdza właściciela, tenant, domenę kreatora i wiadomość, która proponowała przekazanie. Widoczna historia kończy się na tej wiadomości. W kreatorach Kompetencji i Automatyzacji odczytuje się ją z prywatnego snapshotu, a kreator Kursów odtwarza ją przez chroniony odczyt przekazania. Bezpośrednie otwarcie z listy tworzy pustą rozmowę. Dostępność głównej akcji zależy od uprawnień użytkownika i konfiguracji generowania w Lumie.

Próby w przeglądarce przez Caddy objęły prawdziwy model OpenAI, wyjście z menu klawiszem Escape, przejęcie kontroli w trakcie tury, edycję następnego polecenia na ekranie 390 px i podgląd wygenerowanej kompetencji. Dodatkowe przypadki sprawdzają trwałość kontekstu po odświeżeniu i ręczną ścieżkę bez dostępnej konfiguracji AI.
