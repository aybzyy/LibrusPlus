# LibrusPlus

LibrusPlus to niezależny panel ucznia dla dziennika LIBRUS Synergia. Pokazuje ostatnie oceny i ogłoszenia, pozwala przeglądać oceny według przedmiotu i informuje o zmianach. Możesz używać go na komputerze lub jako samodzielnej aplikacji na Androida.

**[Pobierz APK dla Androida 8+](public/LibrusPlus.apk?raw=true)** · [Zmiany w wersji 1.2.1](CHANGELOG.md) · [Suma kontrolna APK](SHA256SUMS)

**[Otwórz stronę LibrusPlus](https://aybzyy.github.io/LibrusPlus/)**. Na komputerze uruchom aktualny lokalny serwer, wybierz **Otwórz mój dziennik**. Panel i oceny otwierają się pod adresem lokalnym.

## Na telefonie

1. Pobierz i otwórz plik `LibrusPlus.apk`. Jeśli Android zapyta o instalację z tego źródła, sprawdź nazwę pobranego pliku i potwierdź instalację.
2. Uruchom aplikację, wybierz **Zaloguj przez LIBRUS** i zaloguj się na stronie dziennika. Następnie wybierz **Wróć do panelu**.
3. Aby otrzymywać informacje o zmianach ocen przy zamkniętym panelu, włącz powiadomienia systemowe. Telefon łączy się z dziennikiem bezpośrednio.

## Na komputerze

Potrzebujesz Node.js 22 lub nowszego, npm i środowiska graficznego. W katalogu projektu wykonaj kolejno poniższe polecenia.

```bash
npm ci
npm run setup:browser
npm start
```

Otwórz [panel lokalny](http://127.0.0.1:4317/), kliknij **Zaloguj przez LIBRUS** i dokończ logowanie w oknie Chromium. Po pierwszej synchronizacji możesz zamknąć okno logowania. Pozostaw kartę panelu otwartą, jeśli chcesz otrzymywać powiadomienia na komputerze. Jeśli na Linuksie brakuje bibliotek Chromium, na dystrybucji obsługiwanej przez Playwright możesz je doinstalować poleceniem `npx playwright install-deps chromium`.

## Praca z dziennikiem

| Widok | Co możesz zrobić |
| --- | --- |
| Ostatnia aktywność | Przejrzeć najnowsze oceny i ogłoszenia w jednym miejscu. |
| Oceny | Wybrać przedmiot, kategorię i semestr. Zobaczyć wagę wpisu i średnią dla wybranych ocen. |
| Powiadomienia | Sprawdzić nowe wpisy i zmiany ocen wykryte od pierwszej synchronizacji. |
| Odświeżanie | Pobrać dane ręcznie albo wybrać odstęp 30 sekund, minuty lub 5 minut przy otwartym panelu. |

Średnia jest orientacyjna. Panel stosuje średnią ważoną ocen liczbowych, przyjmuje wagę 1, gdy dziennik nie podał wagi, i przelicza plus jako +0,5, a minus jako −0,25. Pomija wpisy opisowe oraz oceny oznaczone jako niewliczane lub klasyfikacyjne. Szkoła może stosować inne zasady.

Android planuje sprawdzanie ocen w tle w odstępach od 15 minut. Pierwsze sprawdzenie ustala stan początkowy. Dostęp do sieci, ważność sesji i ustawienia baterii wpływają na czas dostarczenia powiadomienia.

## Logowanie i prywatność

Logowanie odbywa się w oknie LIBRUS. Wersja komputerowa uruchamia serwer dostępny pod adresem zwrotnym i korzysta z osobnej sesji Chromium. Wersja mobilna przechowuje sesję na urządzeniu. **Rozłącz konto** kończy sesję panelu, a na telefonie wyłącza też sprawdzanie ocen w tle.

Po pierwszej udanej synchronizacji panel zapamiętuje sesję. Na komputerze pliki sesji w `~/.librusplus/sessions` są szyfrowane AES-GCM. Klucz znajduje się w ciasteczku HttpOnly używanego profilu przeglądarki. Na Androidzie dodatkowa kopia sesji API jest szyfrowana kluczem z Android Keystore. Panel nie zapisuje hasła. Sesja może wygasnąć wcześniej po stronie LIBRUS. Wtedy wybierz **Zaloguj ponownie**. Jeśli masz włączoną usługę autouzupełniania Androida i zapisane dane dla domeny LIBRUS, Twój menedżer haseł może zaproponować ich wypełnienie w oficjalnym formularzu. Dostępność podpowiedzi zależy od menedżera, WebView i formularza. W razie potrzeby możesz też otworzyć formularz z Ustawień. Publiczna strona otwiera lokalny panel bez przekazywania jej ocen. Na współdzielonym urządzeniu wybierz **Rozłącz konto** po zakończeniu pracy.

Projekt korzysta z nieoficjalnej integracji z Synergią. Dostępne dane zależą od uprawnień konta i aktualnego działania usługi. W zgłoszeniach błędów pomiń dane ucznia, login, hasło, pliki cookies i treść prywatnych wpisów.

## Kod i kompilacja

| Ścieżka | Zawartość |
| --- | --- |
| [public/](public/) | Wspólny interfejs, obliczanie średnich i pakiet APK |
| [server.js](server.js) | Lokalny serwer Node.js i sesja Chromium |
| [android/](android/) | Kod aplikacji Android, synchronizacja w tle i skrypt kompilacji |

Własny APK zbudujesz na Linuksie z JDK 21, Android SDK Platform 35 i Build Tools 35.0.0. Ustaw `ANDROID_HOME` na katalog SDK i uruchom `./android/build.sh`. Wynikiem jest `public/LibrusPlus.apk`. Skrypt podpisuje pakiet kluczem deweloperskim. Zachowaj swój klucz poza repozytorium i używaj go do podpisywania kolejnych aktualizacji swojej kompilacji.

## Szczegóły wpisów

W menu wybierz interesujący Cię widok. Pulpit grupuje do 12 najnowszych wpisów według dnia. W sekcji **Wiadomości** przycisk **Napisz w LIBRUS** otwiera oficjalną skrzynkę, w której możesz wybrać nauczyciela i wysłać wiadomość, jeśli konto ma odpowiednie uprawnienia. Portal może poprosić o zalogowanie.

Kliknij ocenę lub ogłoszenie, aby zobaczyć jego opis, autora i daty dostępne w Synergii. Zakładka **Wiadomości** pokazuje skrzynkę odbiorczą, nadawcę, treść, datę wysłania i nazwy załączników. Otwarcie wiadomości pobiera jej szczegóły. Przycisk **Starsze wiadomości** wczytuje kolejną stronę.

Zakładka **Frekwencja** grupuje zarejestrowane wpisy według rodzaju i pokazuje datę, przedmiot oraz numer lekcji. Procent dotyczy wpisów udostępnionych przez API i jest wyświetlany, gdy zawierają sklasyfikowane obecności. Przy samych wyjątkach od obecności aplikacja pokazuje liczby wpisów.

## Licencja

© 2026 aybzyy i współtwórcy LibrusPlus. Własny kod, dokumentacja i ikona aplikacji są dostępne na [licencji MIT](LICENSE). [Autorstwo, znaki i licencje zależności](THIRD_PARTY_NOTICES.md).
