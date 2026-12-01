# Kreatory AI · przypadki brzegowe i sposób obsługi

[Plan wdrożenia](implementation.md) · [Założenia produktowe](product.md) · [Założenia AI](ai.md)

W tabelach opisano uzgodnioną semantykę i proponowane domyślne zachowania. Każdy przypadek z zapisem wymaga testu skutków w rzeczywistej warstwie domenowej.

## Przerwanie w połowie generowania

Jeśli generator przygotował trzy kompetencje i przerwał pracę przy profilu, trzy kompetencje nadal są widoczne w szkicu, a profil zachowuje ostatni zapisany stan z oznaczeniem przerwania. Po odświeżeniu snapshot odtwarza także niedokończoną turę. Wznowienie uzupełnia te same elementy według stabilnych ID. Zdarzenie dostarczone ponownie nie tworzy duplikatu. Przed Apply walidacja wskazuje niedokończone operacje i ich zależności. Użytkownik może je dokończyć lub jawnie pominąć i zatwierdzić poprawny zestaw.

## Przejście z Asystenta, sesja i pliki

| Przypadek | Zachowanie i punkt egzekwowania |
| --- | --- |
| Prośba pasuje do kilku kreatorów albo nie wskazuje celu | Asystent dopytuje lub pokazuje właściwe, dozwolone wejścia. Core tworzy sesję dopiero po wyborze użytkownika. |
| Podwójne kliknięcie, odświeżenie albo link otwarty w nowej karcie | Ten sam zamiar otwarcia prowadzi do tej samej sesji. Identyfikator w URL wymaga autoryzacji w Core. |
| Link w innym koncie lub organizacji | Core blokuje odczyt zgodnie z konwencją API. Sesja, brief, pliki i zdarzenia są prywatne. |
| Uprawnienie cofnięte albo plugin wyłączony w trakcie pracy | Core blokuje nowe odczyty, generowanie i zapis. Oczekująca praca wraca do weryfikacji aktora przed kolejną operacją. |
| Wspomniany w rozmowie dokument | CTA otwiera źródła. Kreator dysponuje plikiem dopiero po dodaniu go w tej sesji. |
| Jeden z wybranych plików nadal się przetwarza lub ma błąd | Sekcja źródeł pokazuje konkretny stan. Użytkownik może ponowić próbę lub odpiąć plik i świadomie wygenerować z pozostałymi źródłami. |
| Arkusz za duży, uszkodzony lub zawiera makra i formuły | Walidacja pliku i limity przed przetworzeniem. Parser czyta dane, a wykonanie makr i obliczanie zewnętrznych formuł pozostaje wyłączone. Niewiarygodne wartości trafiają do korekty mapowania. Limity rozmiaru i złożoności ustalić na prototypie z reprezentatywnymi plikami. |
| Użytkownik usuwa źródło po wygenerowaniu | Kreator wskazuje, które propozycje na nim polegały, i odświeża ich status. Kolejna tura korzysta z aktualnego wyboru źródeł. |
| Web research jest wyłączony albo link nie działa | Kreator respektuje wybór użytkownika i pokazuje problem z odnośnikiem. Może poprosić o dostępny materiał lub przygotować wyraźnie oznaczoną sugestię w granicach dostępnych danych. |

## Iteracje i zatwierdzenie

| Przypadek | Zachowanie i punkt egzekwowania |
| --- | --- |
| Druga karta lub ręczna zmiana wyprzedza wynik AI | Mutacje mają oczekiwaną wersję. Spóźniona propozycja nie zastępuje nowej wersji. Użytkownik może ponowić polecenie albo przejrzeć połączenie zmian, jeśli zakres jest jednoznaczny. |
| Połączenie realtime zrywa się albo zdarzenia przychodzą w innej kolejności | Web używa kursora i snapshotu. Ponowne połączenie odzyskuje stan tej samej sesji bez ponownego zlecania generowania. |
| Rekord lub zakres wpływu zmienił się po podglądzie | Domena wykrywa konflikt istotnych danych. Kreator zachowuje szkic, odświeża podgląd i wymaga ponownego potwierdzenia zmienionego zakresu. |
| Jedna operacja w zestawie nie przechodzi | Cała transakcja jest wycofywana. Błąd wskazuje operację i przyczynę, a szkic pozostaje dostępny do poprawki lub pominięcia. |
| Pominięta operacja jest zależnością innej zmiany | UI pokazuje operacje, które również trzeba pominąć lub poprawić. Wspólny obiekt pozostaje, jeśli jest jawnie wybrany albo nadal potrzebny do zaakceptowanych zmian. Domena przelicza podgląd i waliduje pozostały zestaw. |
| Utrata odpowiedzi po zapisie | Core pokazuje trwające potwierdzanie i sprawdza wynik po ID zastosowania. Ponowienie tej samej treści zwraca ten sam wynik, a próba użycia ID z inną treścią zwraca konflikt. |
| Generowanie zgłosiło błąd techniczny | Kreator pokazuje problem i zachowuje ostatnią prawidłową wersję. Status techniczny i pytanie do użytkownika to osobne typy zdarzeń. |

## Kompetencje

| Przypadek | Zachowanie i punkt egzekwowania |
| --- | --- |
| Podobnie nazwana kompetencja ma inną treść lub poziomy | AI pokazuje różnicę i proponuje wybór. Zmiana wspólnej definicji uwzględnia profile poza edytowaną grupą. |
| Macierz ma dwa arkusze dla tej samej roli, dwie skale albo puste komórki | Pokazać konflikty, użyte zakładki i zakresy komórek. Użytkownik potwierdza mapowanie. Przy edycji pusta komórka domyślnie zachowuje wymaganie. |
| Weryfikator jest niejednoznaczny, nieaktywny lub zmienił się po zatwierdzeniu pola | Admin wybiera pasującą aktywną osobę. Core lub plugin ponownie waliduje wybór przy podglądzie i zapisie. |
| Zmiana wymaganego poziomu w kilku profilach dotyczy tej samej osoby | Plugin liczy wpływ dla unikalnych osób przed i po, biorąc pod uwagę wszystkie przypisane profile i kumulację poziomów. Pokazuje zbiorczy wynik. |
| Usunięcie niższego poziomu lub zmiana warunku wpływa na wyższe poziomy i istniejące potwierdzenia | Podgląd uwzględnia zależne poziomy, użycie w profilach i zmianę bieżących wyników zgodnie z regułami pluginu. Jeżeli naruszono powiązania, kreator wskazuje wymagane korekty. |
| Trwałe usunięcie kompetencji z historią i plikami | Pokazać zasięg usunięcia i zażądać osobnego potwierdzenia. W transakcji użyć natywnej operacji, która usuwa kompetencję, jej powiązania z profilami i dane historyczne. Po zapisie dokumenty stają się niedostępne. Istniejący proces sprzątania pluginu usuwa osierocone obiekty ze storage. |
| Usunięcie profilu przypisanego pracownikom | Zachować obowiązujące reguły domenowe. Kreator wskazuje blokadę i pozwala pominąć usunięcie. Przeniesienie przypisań odbywa się w istniejącym UI. |
| Symulacja dużego zestawu jest wolna | Przeprowadzić wersjonowane wyliczenie w tle, jeśli pomiary potwierdzą potrzebę. UI wskazuje, dla której wersji trwa obliczenie. Gotowy wynik musi odpowiadać zestawowi przed zatwierdzeniem. |

## Automatyzacje i szablony

| Przypadek | Zachowanie i punkt egzekwowania |
| --- | --- |
| Prośba wymaga dwóch zdarzeń startowych i dwóch workflow | Kreator wyjaśnia podział i pozwala wybrać pierwsze workflow. Kolejne wejście przenosi odpowiedni brief. |
| Zmienna maila jest niedostępna na danej gałęzi | Walidator wskazuje krok i pole. Użytkownik poprawia mapowanie, wybiera wartość zgodną z typem lub zmienia strukturę przed zapisem. |
| Szablon współdzielony lub brak uprawnienia do jego zmiany | Przy uprawnieniu proponować kopię i podgląd zależności. Bez uprawnienia udostępnić wybór dozwolonego istniejącego szablonu i wskazać blokadę zmian treści. |
| Mail odwołuje się do nowego szablonu lub szablon został zmieniony po symulacji | Podgląd renderuje proponowaną wersję, a zapis kontroluje rewizje i zgodność referencji. Zmiana szablonu, która psuje inne aktywne workflow, podlega istniejącej walidacji zależności. |
| Symulacja albo zapis aktywnej reguły nie powiódł się | Symulacja używa danych przykładowych i podglądu. Przy błędzie zapisu obowiązuje poprzednia aktywna wersja, a nowa pozostaje w szkicu. |
| Workflow i szablon zapisują się w różnych miejscach wywołania | Wspólna transakcja Core obejmuje oba zapisy oraz dopuszczone zmiany stanu, audyt i outbox. Test wymusza błąd między tymi zapisami i sprawdza oba rekordy. |
