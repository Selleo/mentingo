# Mentingo --- analiza GitHub i plan wzrostu

*Podsumowanie rozmowy z 2 grudnia 2026 r.*

## Cel

Porównać Mentingo z dwoma projektami open source, zrozumieć mechanizmy
ich popularności na GitHubie, a następnie przygotować listę działań,
które można zlecić zespołowi na najbliższy tydzień.

> **Uwaga:** poniższy dokument porządkuje ustalenia i rekomendacje z
> rozmowy. Liczby dotyczące gwiazdek, forków, commitów i wzrostu
> repozytoriów oraz szczegóły odczytane z GitHuba należy traktować jako
> dane przytoczone w rozmowie, a przed podjęciem decyzji lub publikacją
> materiałów ponownie zweryfikować bezpośrednio w repozytoriach i
> narzędziach analitycznych.

------------------------------------------------------------------------

## 1. Porównanie projektów

W rozmowie porównywane były:

-   **Mentingo** --- repozytorium `Selleo/mentingo`
-   **ClassroomIO**
-   **Chamilo**

### Syntetyczne wnioski

  -----------------------------------------------------------------------
  Obszar            Mentingo          ClassroomIO       Chamilo
  ----------------- ----------------- ----------------- -----------------
  Główne            AI-native LMS dla Nowoczesna        Dojrzały,
  pozycjonowanie    enterprise L&D    open-source       rozbudowany
                                      platforma         klasyczny LMS
                                      edukacyjna / LMS  

  Największy atut   AI Mentor, voice  Nowoczesny        Szerokość
                    role-play,        produkt i         funkcjonalna i
                    generowanie       dystrybucja open  wieloletnia
                    kursów            source            dojrzałość

  UX / nowoczesność Mocny potencjał   Mocny             Wrażenie bardziej
                                                        tradycyjnego
                                                        LMS-a

  Funkcjonalność    Rozwijana         Średnia /         Bardzo
  klasycznego LMS                     rozwijana         rozbudowana

  Licencja          MIT               AGPL-3            GPL-3
  przytoczona w                                         
  rozmowie                                              

  Główna przewaga   Do zbudowania     Dobre GitHub      Długoletnia
  dystrybucyjna                       positioning i     społeczność i
                                      widoczność        baza wdrożeń
  -----------------------------------------------------------------------

### W czym ClassroomIO jest lepsze

-   Bardzo czytelnie komunikuje kategorię produktu: open-source
    education platform i alternatywa dla znanych LMS-ów.
-   Wykorzystuje rozpoznawalne punkty odniesienia, m.in. Moodle, edX,
    Thinkific i Teachable.
-   README, GitHub Topics, dokumentacja, self-hosting i materiały dla
    kontrybutorów wspierają odkrywalność repozytorium.
-   Repozytorium sprawia wrażenie aktywnie rozwijanego projektu
    społecznościowego.
-   W rozmowie wskazano Product Hunt i listy trendingowe jako elementy
    jego dystrybucji.

### W czym Chamilo jest lepsze

-   Duża dojrzałość klasycznego LMS-a.
-   Rozbudowane funkcje, m.in. SCORM, attendance, assignments,
    gradebook, certyfikaty, wielojęzyczność, API, integracje i
    uprawnienia.
-   Wieloletnia historia, społeczność i baza wdrożeń.
-   Popularność Chamilo nie powinna być oceniana wyłącznie przez liczbę
    GitHub stars --- projekt ma długą historię i znaczący kontekst poza
    GitHubem.

### W czym Mentingo ma przewagę

-   **AI jest centralną częścią produktu**, a nie tylko dodatkiem do
    tradycyjnego LMS-a.
-   AI Mentor, rozmowy głosowe, role-play, automatyczna ewaluacja i AI
    Course Architect mogą tworzyć spójny cykl treningowy.
-   MIT jest bardziej liberalną licencją niż AGPL-3 czy GPL-3, co może
    ułatwiać wykorzystanie kodu w rozwiązaniach własnościowych.
-   Możliwe jest wyraźniejsze wyróżnienie się na rynku przez praktyczne
    scenariusze treningowe: sprzedaż, obsługa klienta, compliance i
    trudne rozmowy.

**Wniosek pozycjonujący:** Mentingo nie powinno komunikować się
wyłącznie jako kolejny LMS. Mocniejsza propozycja to:

> **Open-source AI-native LMS for enterprise training.**

------------------------------------------------------------------------

## 2. Reverse engineering popularności

### ClassroomIO --- mechanizmy wzrostu wskazane w rozmowie

W rozmowie przytoczono orientacyjne dane:

-   około 1 700 GitHub stars,
-   około 392 forki,
-   repozytorium utworzone w listopadzie 2023 r.,
-   wzrost około 121 stars w 90 dni i 39 stars w 30 dni,
-   około 36 contributorów,
-   obecność na listach trendingowych.

Wartości wymagają ponownego sprawdzenia.

Potencjalne mechanizmy wzrostu:

1.  **Szeroka brama wejściowa** --- pozycjonowanie jako open-source
    alternatywa dla znanych platform edukacyjnych.
2.  **GitHub jako kanał marketingowy** --- README, Topics, dokumentacja,
    self-hosting i instrukcje kontrybucji są częścią dystrybucji.
3.  **Launch distribution** --- Product Hunt i inne kanały premierowe
    mogły kierować ruch do repozytorium.
4.  **Aktywność projektu** --- regularne commity, PR-y i rozwój produktu
    podtrzymują zainteresowanie.
5.  **Efekt flywheel** --- stars → forks → contributors → activity →
    discovery → kolejne stars.

Wniosek: wzrost ClassroomIO nie wyglądał w przytoczonych danych na
pojedynczy, krótkotrwały spike. Bardziej prawdopodobny jest efekt
połączenia dobrego pozycjonowania, dystrybucji i ciągłej aktywności.

### Chamilo --- inny model popularności

W rozmowie wskazano, że Chamilo rozwija się od 2010 r., ma długą
historię wydań i commitów oraz dużą bazę użytkowników.

Jego przewaga wynika przede wszystkim z:

-   longevity,
-   installed base,
-   kompletności funkcjonalnej,
-   społeczności,
-   zaufania budowanego przez lata.

To inny model niż viralowy wzrost repozytorium na GitHubie. Nie należy
bezpośrednio porównywać tempa zdobywania stars przez młody projekt z
projektem o kilkunastoletniej historii.

### Co trzeba sprawdzić, aby ocenić naturalność wzrostu

Sama liczba stars nie dowodzi organiczności ani jej braku. Dla każdego
repozytorium warto zebrać:

-   dzienną lub tygodniową historię stars,
-   daty release'ów,
-   daty istotnych publikacji i launchy,
-   daty wejścia na GitHub Trending,
-   wzrost liczby forków i contributorów,
-   liczbę i rozkład aktywnych kontrybutorów,
-   źródła ruchu, jeśli są dostępne,
-   powiązane posty na Reddit, Hacker News, Product Hunt i w mediach
    społecznościowych.

Szukamy korelacji między skokami stars a konkretnymi wydarzeniami. Bez
takich danych nie należy przypisywać wzrostu konkretnej kampanii ani
stwierdzać, że był sztuczny.

------------------------------------------------------------------------

## 3. Audyt komunikacji Mentingo --- wnioski z rozmowy

W poprzedniej analizie repozytorium `Selleo/mentingo` wskazano, że
projekt ma już istotne elementy oferty:

-   licencję MIT,
-   self-hosting,
-   AWS Marketplace,
-   AI Mentor,
-   voice role-play,
-   AI course generation,
-   SCORM,
-   white-label,
-   multi-tenancy.

Główna diagnoza: problemem nie musi być brak funkcjonalności, lecz to,
że najważniejsze wyróżniki nie są wystarczająco widoczne na początku
README i na stronie repozytorium.

Najbardziej wyróżniający element do pokazania to:

**voice role-play + ocena rozmowy + informacja zwrotna.**

To można zademonstrować w kilkunastu sekundach i łatwo zrozumieć bez
czytania długiej listy funkcji.

------------------------------------------------------------------------

## 4. Proponowane pozycjonowanie

### GitHub description

Proponowana wersja:

> Open-source AI-native LMS with AI Mentor & role-play. Self-hosted
> alternative to Moodle, Docebo and Open edX.

To propozycja do przetestowania. Przed użyciem porównań z konkurencją
należy upewnić się, że Mentingo rzeczywiście pokrywa oczekiwania
użytkowników szukających alternatywy dla tych produktów.

### Pierwszy ekran README

Proponowany nagłówek:

> # Mentingo --- Open-source AI-native LMS
>
> **Self-hosted alternative to Moodle & Docebo with AI Mentor, voice
> role-play and AI course generation.**
>
> Turn company knowledge into training. Let employees practice real
> conversations with AI. Automatically evaluate their performance.
>
> `MIT licensed` · `Self-hosted` · `White-label` · `SCORM` ·
> `Multi-tenant` · `TypeScript`

Bezpośrednio pod tym powinien znaleźć się krótki GIF lub film
pokazujący:

1.  pracownik rozpoczyna rozmowę głosową z AI Mentorem,
2.  przechodzi przez scenariusz treningowy,
3.  kończy rozmowę,
4.  otrzymuje ocenę i feedback.

### Proponowany komunikat produktowy

Zamiast prezentować funkcje jako odrębne punkty:

> Voice Practice, AI Assessment, Group Management, Outlook Integration

lepiej pokazać rezultat:

> **Practice a difficult conversation with AI. Get scored. Improve.
> Repeat.**

Przykładowe scenariusze:

-   Sales negotiation
-   Performance review
-   Compliance inspection
-   Customer complaint

------------------------------------------------------------------------

## 5. Lista zadań na ten tydzień

### P0 --- najważniejsze, do wykonania w pierwszej kolejności

#### 1. Zmienić GitHub description

**Zadanie:** przygotować i wdrożyć nowy opis repozytorium.

Proponowany tekst:

> Open-source AI-native LMS with AI Mentor & role-play. Self-hosted
> alternative to Moodle, Docebo and Open edX.

**Kryterium ukończenia:** nowy opis widoczny na stronie repozytorium;
porównania z konkurencją zgodne z rzeczywistymi możliwościami produktu.

#### 2. Przebudować pierwsze 20% README

**Zadanie:** zmienić kolejność i hierarchię informacji.

Proponowana kolejność:

1.  nazwa i jednozdaniowa propozycja wartości,
2.  krótki GIF lub film pokazujący AI Mentor,
3.  linki: Demo / Documentation / Deploy,
4.  sześć najważniejszych korzyści,
5.  licencja, self-hosting i kluczowe informacje techniczne,
6.  dopiero później pełna lista funkcji i szczegóły techniczne.

**Kryterium ukończenia:** osoba odwiedzająca repozytorium rozumie w
kilka sekund, czym jest Mentingo i czym różni się od klasycznego LMS-a.

#### 3. Przygotować demo AI Mentor

**Zadanie:** nagrać 20--30 sekund materiału pokazującego pełny przebieg
voice role-play i ocenę.

**Kryterium ukończenia:** GIF lub film gotowy do osadzenia w README,
release notes i postach promocyjnych.

#### 4. Uporządkować GitHub Topics

Proponowane tematy do rozważenia:

-   `lms`
-   `open-source-lms`
-   `learning-management-system`
-   `moodle-alternative`
-   `docebo-alternative`
-   `openedx-alternative`
-   `ai-lms`
-   `ai-tutor`
-   `ai-mentor`
-   `roleplay`
-   `corporate-training`
-   `employee-training`
-   `compliance-training`
-   `self-hosted`
-   `white-label`
-   `scorm`
-   `edtech`
-   `hrtech`
-   `typescript`

Należy wybrać tylko tematy rzeczywiście zgodne z produktem i limitem
GitHuba.

#### 5. Dodać sekcję porównawczą

**Zadanie:** przygotować uczciwe porównanie Mentingo z Moodle, Open edX,
Docebo i ClassroomIO.

Porównywać m.in.:

-   AI Mentor i role-play,
-   generowanie kursów,
-   klasyczne funkcje LMS,
-   self-hosting,
-   white-label,
-   multi-tenancy,
-   SCORM,
-   licencję,
-   integracje.

**Kryterium ukończenia:** czytelna tabela w README lub osobna strona
dokumentacji. Nie przypisywać konkurencji brakujących funkcji bez
weryfikacji.

### P1 --- działania wspierające wzrost

#### 6. Przygotować release jako wydarzenie marketingowe

Następny release powinien komunikować jeden mocny rezultat, a nie tylko
wyliczać zmiany.

Przykładowy tytuł:

> Mentingo --- Open-source AI Role-play for Employee Training

Release notes powinny zawierać:

-   krótki opis problemu,
-   demo,
-   najważniejsze możliwości,
-   konkretne scenariusze użycia,
-   link do instalacji i dokumentacji,
-   zaproszenie do wypróbowania i oznaczenia repozytorium gwiazdką.

#### 7. Przygotować trzy krótkie use case'y

Proponowane scenariusze:

1.  Sales role-play,
2.  Compliance training,
3.  Customer support training.

Każdy powinien mieć krótki opis, GIF lub klip oraz link do odpowiedniej
funkcji lub demo.

#### 8. Uprościć ścieżkę uruchomienia

**Zadanie:** sprawdzić, czy nowy użytkownik może szybko przejść od
repozytorium do działającej instancji.

Warto wyeksponować:

-   wymagania,
-   instalację krok po kroku,
-   konfigurację,
-   uruchomienie demo,
-   dane przykładowe,
-   sposób uzyskania pomocy.

Jeśli proces jest prosty, pokazać go jako „quick start". Nie obiecywać
instalacji jednym poleceniem, jeśli faktycznie wymaga więcej kroków.

#### 9. Zgłosić Mentingo do katalogów open source

Sprawdzić możliwość dodania projektu do:

-   `awesome-selfhosted`,
-   list i katalogów dotyczących LMS,
-   katalogów EdTech,
-   katalogów narzędzi AI i HRTech.

Przed wysłaniem PR należy sprawdzić zasady danego katalogu i dopasować
opis do jego kryteriów.

### P2 --- launch i dystrybucja

#### 10. Przygotować Product Hunt launch

Proponowany tytuł:

> Mentingo --- Open-source AI role-play platform for employee training

Nie pozycjonować premiery wyłącznie jako „kolejnego LMS-a". Głównym
materiałem powinno być demo AI role-play.

Przygotować:

-   tytuł i tagline,
-   opis produktu,
-   galerię lub krótki film,
-   logo i grafiki,
-   link do GitHuba,
-   link do demo,
-   odpowiedzi na typowe pytania.

Launch powinien być zaplanowany z wyprzedzeniem i wsparty autentyczną
komunikacją społeczności. Nie kupować głosów ani nie organizować
sztucznego engagementu.

#### 11. Przygotować Show HN

Proponowany kąt komunikacyjny:

> Show HN: Mentingo --- open-source AI-native LMS with voice role-play

Post powinien zawierać konkretne demo, opis problemu, technologię i
informację o licencji. Warto być gotowym do odpowiadania na pytania
techniczne.

#### 12. Przygotować publikacje w społecznościach

Potencjalne kanały:

-   Reddit: społeczności self-hosted, open source, EdTech i LMS,
-   Hacker News,
-   LinkedIn firmy i członków zespołu,
-   X,
-   Indie Hackers.

Każda publikacja powinna wnosić konkretną wartość: demo, opis
rozwiązania problemu lub lekcję techniczną. Unikać identycznego,
masowego cross-postingu.

------------------------------------------------------------------------

## 6. Proponowany harmonogram

  -----------------------------------------------------------------------
  Dzień                   Zadania                 Rezultat
  ----------------------- ----------------------- -----------------------
  Poniedziałek            Description, plan       Nowe pozycjonowanie
                          README, audyt Topics    

  Wtorek                  README, porównanie,     Uporządkowana strona
                          Quick Start             repo

  Środa                   GIF/demo AI Mentor,     Gotowe materiały
                          materiały use case      wizualne

  Czwartek                Release, zgłoszenia do  Pierwsza fala
                          katalogów,              dystrybucji
                          przygotowanie launchy   

  Piątek                  Show HN / wybrane       Dane o skuteczności
                          społeczności, analiza   kanałów
                          efektów                 
  -----------------------------------------------------------------------

Product Hunt warto zaplanować jako osobny, przygotowany launch, a nie
robić go na siłę w tym samym tygodniu, jeśli materiały nie są gotowe.

------------------------------------------------------------------------

## 7. Mierzenie efektów

W rozmowie zaproponowano orientacyjny cel wzrostu z 77 do 150 stars. To
ambitny cel kampanii, ale nie powinien być jedyną miarą sukcesu.

Warto monitorować:

  -----------------------------------------------------------------------
  Metryka                             Co mówi
  ----------------------------------- -----------------------------------
  GitHub stars dziennie               Czy rośnie zainteresowanie repo

  Forks                               Czy użytkownicy chcą
                                      eksperymentować z kodem

  Unique visitors                     Czy działania przyciągają ruch

  Clone traffic                       Czy użytkownicy pobierają projekt

  Issues i discussions                Czy pojawia się realne
                                      zainteresowanie

  Nowi contributors                   Czy rośnie społeczność

  Demo visits / sign-ups              Czy zainteresowanie przekłada się
                                      na użycie produktu

  Źródło ruchu                        Który kanał faktycznie działa
  -----------------------------------------------------------------------

Dla każdego launchu warto zapisać datę i godzinę publikacji, kanał,
link, liczbę wejść oraz zmianę stars w kolejnych 24--72 godzinach.

**Ważne:** stars są wskaźnikiem widoczności i zainteresowania, a nie
dowodem użycia produktu. Należy je analizować razem z forkami, ruchem,
instalacjami i aktywnością społeczności.

------------------------------------------------------------------------

## 8. Najważniejsze decyzje strategiczne

1.  **Nie promować Mentingo jako „kolejnego LMS-a".** Promować AI-native
    training i praktyczne ćwiczenie rozmów z AI.
2.  **Wykorzystać klasyczne słowa kluczowe LMS.** „Open-source LMS",
    „Moodle alternative", „self-hosted LMS" i „corporate training"
    pomagają użytkownikom znaleźć projekt, ale muszą być poparte
    funkcjonalnością.
3.  **Pokazać wyróżnik przed listą funkcji.** Voice role-play i
    automatyczna ocena powinny znaleźć się na pierwszym ekranie README.
4.  **Traktować GitHub jako kanał dystrybucji.** README, Topics, release
    notes, dokumentacja i łatwy start są elementami marketingu produktu.
5.  **Każdą dużą funkcję traktować jako okazję do osobnego launchu.** AI
    Mentor, voice role-play, AI Course Architect czy integracje mogą
    dostarczać kolejnych powodów do zainteresowania repozytorium.
6.  **Mierzyć jakość wzrostu.** Oprócz stars obserwować forki, klony,
    dyskusje, kontrybutorów i użycie demo.

## Rekomendacja końcowa

Największą szansą Mentingo jest połączenie dwóch rzeczy:

-   szerokiej, łatwej do znalezienia kategorii: **open-source,
    self-hosted LMS**,
-   mocnego wyróżnika: **AI Mentor i voice role-play do treningu
    pracowników**.

ClassroomIO jest inspiracją w zakresie GitHub positioning i dystrybucji
open source. Chamilo jest punktem odniesienia dla dojrzałości
klasycznego LMS-a. Mentingo powinno wykorzystać te lekcje, ale zbudować
własną kategorię wokół AI-native employee training.
