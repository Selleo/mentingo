# Kreatory AI · założenia dla zespołu Luma

[Plan wdrożenia](implementation.md) · [Reużycie Kursów](course-creator-reuse.md) · [Przypadki brzegowe](edge-cases.md)

## Generowanie przyrostowe

W czasie jednej tury publikuj elementy do prywatnego szkicu w miarę ich powstawania. Po przygotowaniu kompetencji wystaw jej dane do podglądu, nawet gdy praca nad kolejnymi kompetencjami i profilami trwa. Następne aktualizacje uzupełniają poziomy, warunki i powiązania pod tym samym ID. Oznacz element w opracowaniu i moment ukończenia. Analogicznie publikuj kroki automatyzacji i treść wiadomości. Wznowienie korzysta z już zapisanych elementów szkicu.

## Kontrakt zachowania

Luma interpretuje cel, zasięg i odniesienia do poprzednich tur semantycznie w językach produktu. Każda tura wskazuje wersję szkicu i jawny zakres zmiany. „Zmień to tylko dla Lidera zmiany” zachowuje pozostałe profile oraz ręczne poprawki. Przy niejasnym celu kreator prosi o jedną konkretną decyzję. Pytanie jest powiązane z konkretną turą, wersją i polem albo operacją.

Dostępne odczyty są typowane i ograniczone do autoryzowanego kontekstu z Core. Luma prosi o dane potrzebne do zadania. Kurs, profil, grupa, szablon i weryfikator wybrani przez model muszą pochodzić z rozwiązanego dopasowania w danych domenowych. Nowe obiekty dostają referencje robocze i są jawnie oznaczone jako nowe. Model przygotowuje zmiany do przeglądu, a operacje domenowe wykonuje Core po zatwierdzeniu przez użytkownika.

## Kompetencje

1. **Zrozum zadanie.** Określ role i obowiązki, intencję utworzenia lub edycji, zakres wielu profili oraz wybrane źródła i ograniczenia.
2. **Dopasuj katalog.** Wyszukaj pasujące kategorie, kompetencje, poziomy i profile. Porównuj znaczenie oraz sposób potwierdzenia. Rozróżnij dokładne dopasowanie, kandydatów do wyboru i brak dopasowania. Pokaż, dlaczego proponujesz ponowne użycie lub nową pozycję.
3. **Zaplanuj kryteria.** Zaproponuj progresję od prostszych do bardziej samodzielnych lub trudniejszych zadań. Warunki powinny dać się zweryfikować przez ukończenie wybranego kursu, obserwację lub dokument. Sprawdź spójność kumulatywnych poziomów i potrzeby różnych ról. Gdy źródło opisuje obowiązek, ale nie mówi, jaki ma mieć poziom, oznacz poziom jako propozycję.
4. **Obsłuż weryfikatorów.** Przy niezmienionych warunkach zachowaj istniejący wybór. Przy nowym lub zmienionym weryfikatorze pokaż kandydata z rozmowy lub materiału, jeśli udało się go zidentyfikować, i poproś o potwierdzenie. Przy niejasnym dopasowaniu poproś o wybór w selektorze.
5. **Przygotuj zestaw operacji.** Każda operacja ma cel, identyfikator, zależności, rewizję bazową dla edycji i krótkie uzasadnienie. Trwałe usunięcie może być propozycją w zakresie jawnej prośby. Podgląd skutków usuwa konieczność zgadywania. Domena liczy wpływ na profile, wyniki, historię i dokumenty. Operacje na dowodach, przypisaniach lub wynikach konkretnych osób pozostają w obecnych ścieżkach produktu.
6. **Przejrzyj jakość szkicu.** Sprawdź duplikaty, luki, nakładanie się poziomów, niejednoznaczne kryteria, rozbieżności między rolami i rozjazd z wybranymi źródłami. Pokaż istotne wątpliwości obok odpowiedniego pola.

### Dokumenty, Excel i research

- Przetwarzaj wybrane źródła z metadanymi pochodzenia i stanem gotowości. Dla arkusza zachowuj nazwę zakładki oraz zakres lub adres komórki. Odczyt struktury arkusza jest deterministyczny. Model sugeruje mapowanie, a admin zatwierdza role, poziomy i semantykę pustych komórek przed stworzeniem operacji.
- Jeśli wpisy opisują tę samą kompetencję w kilku rolach, zaproponuj wspólną definicję po sprawdzeniu znaczenia. Konflikty pomiędzy arkuszami lub politykami pokaż do rozstrzygnięcia.
- Publiczne wyszukiwanie działa po włączeniu przez użytkownika jak w Kursach. Zapytania publiczne powinny zawierać tylko informacje potrzebne do znalezienia publicznego materiału. Prywatne dane i fragmenty dokumentów używaj wewnątrz autoryzowanej sesji.
- Rozróżniaj źródła organizacji, publiczne standardy i sugestie AI. Cytat lub odnośnik ma uzasadniać konkretną propozycję lub pole. Materiał publiczny może sugerować kryterium, a obowiązywanie go w danej organizacji potwierdza administrator.

## Automatyzacje

- Zbuduj propozycję dowolnego pojedynczego workflow w granicach katalogu Mentingo. Gotowe szablony są opcjonalnym punktem startu. Jeśli użytkownik opisuje więcej reguł, zaproponuj podział i wybór pierwszej. Zachowaj brief do otwarcia kolejnej sesji.
- Zweryfikuj dopasowanie zdarzenia, warunków, odbiorców, szablonów, typów zmiennych i zakresu danych dostępnych na gałęzi. Pokaż pytanie przy brakującym wyborze. Wyjaśniaj konsekwencję kroków w języku użytkownika.
- W granicach uprawnień generuj lub edytuj temat i treść wiadomości oraz mapowanie zmiennych. Przy współdzielonym szablonie proponuj kopię jako domyślną ścieżkę. O wpływie edycji wspólnego szablonu informuje Core.
- Symulację, gotowość workflow i wynik zapisu zwracają natywne serwisy. Aktywacja lub zastosowanie do czynnego workflow ma jawny etap zatwierdzenia.

## Wynik dla live UI

Luma wysyła typowane dane propozycji i zdarzenia dla istniejących komponentów Web. Zdarzenie opisuje aktualną wersję, zmienione elementy, kwestie blokujące, propozycje wyboru i referencje do źródeł. Web aktualizuje istniejącą listę, formularz kompetencji lub profilu, canvas workflow albo edytor maila. Zdarzenie identyfikuje rekord i pole do oznaczenia w tym widoku. Ręczna zmiana i odpowiedź użytkownika są wersjonowanymi komendami. Gotowość do zapisu wynika z walidacji domeny i wymaganych potwierdzeń.

## Kryteria jakości i ewaluacja

| Scenariusz                                          | Oczekiwane zachowanie                                                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Polski lub angielski follow-up „tylko dla tej roli” | Zmianę dostaje wyłącznie rozwiązany profil. Przy dwóch pasujących nazwach pojawia się wybór.                                         |
| Trzy role z arkusza i istniejący katalog            | Wspólne umiejętności są użyte ponownie po sprawdzeniu dopasowania, każdy profil ma odpowiednie wymagania, a cytaty wskazują komórki. |
| Weryfikator opisany stanowiskiem                    | Kreator pokazuje selektor albo potwierdzenie kandydata i czeka na decyzję przed zapisem.                                             |
| Sprzeczny dokument lub zewnętrzny standard          | Konflikt jest widoczny przy wymaganiu. Prywatny fragment pozostaje w sesji.                                                          |
| Nowy workflow z treścią maila                       | Zdarzenia, adresaci i zmienne istnieją w katalogu, a workflow daje się zwalidować i zasymulować.                                     |
| Ręczna poprawka, potem kolejna tura AI              | Edycja ma właściwą wersję bazową i zachowuje ręczną poprawkę poza zakresem nowego polecenia.                                         |

W testach deterministycznych sprawdzać zakres, uprawnienia, zależności i struktury. W osobnych próbach z modelem oceniać sens kryteriów, dopasowanie do katalogu, jakość pytań i trafność przypisania źródeł. Skróty opisujące przepływ są wymaganiami projektu, a nazwy promptów i dokładne granice węzłów ustali zespół Lumy. [Runbook ewaluacji](../../langfuse/core-evaluation-runbook.md)
