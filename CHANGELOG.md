# Historia zmian

## 1.2.2 · 9 grudnia 2026

- Zachowanie zaktualizowanej kopii sesji po udanym odczycie danych dziennika, również gdy serwer zmieni ciasteczka po sprawdzeniu konta.
- Chwilowy błąd Android Keystore, niepełna odpowiedź konta lub odmowa dostępu HTTP 403 nie usuwają zapisu logowania z powodu samego błędu.
- Panel rozróżnia brak sesji na urządzeniu, odmowę dostępu i żądanie ponownego logowania przez serwer.

## 1.2.1 · 9 grudnia 2026

- Android uwzględnia aktualizacje ciasteczek sesji przekazywane w odpowiedziach API.
- Błędy serwera i odmowa dostępu do pojedynczego modułu mają osobną obsługę od wygaśnięcia logowania.
- Oficjalny formularz LIBRUS korzysta z mechanizmu autouzupełniania Androida. Po wygaśnięciu sesji można wybrać zapisane dane w menedżerze haseł.

## 1.2.0 · 7 grudnia 2026

- Osobne widoki pulpitu, ocen, wiadomości, ogłoszeń, frekwencji, powiadomień i ustawień.
- Pulpit pokazuje do 12 najnowszych wpisów z podziałem na dni. Etykieta i kolor wskazują rodzaj wpisu.
- Przycisk **Napisz w LIBRUS** otwiera oficjalną skrzynkę. Użytkownik wybiera odbiorcę i wysyła wiadomość w portalu zgodnie z uprawnieniami konta.

## 1.1.0 · 7 grudnia 2026

- Skrzynka odbiorcza z treścią wiadomości, szczegóły ocen i ogłoszeń oraz rejestr frekwencji.
- Własna ikona L+ i licencja MIT.
- Wznawianie ważnej sesji po ponownym otwarciu panelu lub aplikacji Android.
- Zaszyfrowany zapis sesji na urządzeniu i usunięcie go po rozłączeniu konta.
- Osobna sesja dla każdego profilu przeglądarki. Strona publiczna otwiera panel lokalny bez odbierania ocen.

## 1.0.0 · 7 grudnia 2026

Pierwsza wersja panelu na komputer i Androida 8+.

- Wspólny widok najnowszych ocen i ogłoszeń z konta LIBRUS Synergia.
- Filtrowanie ocen według przedmiotu, kategorii i semestru oraz orientacyjna średnia ważona.
- Ręczne odświeżanie, trzy odstępy automatycznej synchronizacji i powiadomienia o zmianach.
- Samodzielna aplikacja Android z opcjonalnym sprawdzaniem ocen w tle.

### Zakres weryfikacji

Sprawdzono pobieranie APK, podpis pakietu oraz filtrowanie i obliczanie średnich w przeglądarce na danych testowych. Logowanie na rzeczywistym koncie i dostarczanie powiadomień na fizycznym telefonie wymagają potwierdzenia.
