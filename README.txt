# Czółko Online — prototyp

## Co działa
- pokoje z kodem, dołączanie z różnych urządzeń,
- wspólna pula własnych haseł,
- brak limitu czasu,
- kolejka graczy, pomijanie i punkt za odgadnięcie.

## Uruchomienie online
1. Załóż projekt w Supabase: https://supabase.com/
2. W SQL Editor uruchom cały plik `supabase.sql`.
3. W Project Settings -> API skopiuj Project URL i anon/public key.
4. W `app.js` podmień `WKLEJ_SUPABASE_URL` i `WKLEJ_SUPABASE_ANON_KEY`.
5. Wrzuć trzy pliki (`index.html`, `app.js`, `supabase.sql`) na hosting statyczny, np. Netlify lub GitHub Pages.
6. Otwórz stronę na kilku urządzeniach i przetestuj.

## Ważne
To wersja demonstracyjna z otwartymi politykami RLS, żeby łatwo uruchomić prototyp. Nie przechowuj danych osobowych ani nie udostępniaj jej publicznie na dużą skalę bez utwardzenia uprawnień, walidacji i ochrony przed spamem. Pokój nie ma jeszcze automatycznego usuwania starych danych.
