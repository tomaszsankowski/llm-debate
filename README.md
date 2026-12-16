# llm-debate

Lokalna aplikacja webowa do konfigurowania, prowadzenia i analizowania debat dwóch agentów opartych na modelu językowym. Agenci reprezentują różne stanowiska w zadanym konflikcie, bronią swoich poglądów i próbują przekonać drugą stronę. Mogą zmienić stanowisko pod wpływem argumentów rozmówcy.

## Funkcje

- Interfejs, instrukcje agentów i debaty w języku polskim.
- Jasny i ciemny motyw, przełączany ikoną w górnym pasku. Wybór jest zapamiętywany w przeglądarce; przy pierwszym wejściu aplikacja korzysta z preferencji systemu.
- Dwie strony konfliktu korzystające z wybranego modelu Gemini przez API.
- Zapis identyfikatora modelu w debacie i eksporcie.
- Konfiguracja scenariusza, stanowisk, celów i cech obu agentów przed rozpoczęciem rozmowy.
- Jedna aktywna debata z naprzemiennymi wypowiedziami.
- Podgląd rozmowy w formie dymków oraz sterowanie jej przebiegiem.
- Automatyczny zapis debat i przeglądanie historii.
- Eksport pojedynczej debaty do pliku JSON.

Debatę prowadzą dwie strony konfliktu, bez udziału mediatora.

## Konfiguracja debaty

### Scenariusz i przebieg

| Ustawienie | Opis | Wartość domyślna |
|---|---|---|
| Temat debaty | Przedmiot sporu lub pytanie. Pierwsze 160 znaków tematu służy jako nazwa w historii | Pole wymagane |
| Pytanie do rozstrzygnięcia | Opcjonalne doprecyzowanie tematu w ustawieniach rozmowy | Puste |
| Opis debaty | Fakty, okoliczności i założenia dostępne obu stronom | Puste |
| Model dla obu agentów | Gemini 3.5 Flash-Lite, Gemini 3.8 Flash lub Gemini 4 Hydrogen | Gemini 3.5 Flash-Lite |
| Rozpoczynający | Agent A, agent B albo losowanie | Agent A |
| Limit rund | Maksymalna liczba rund rozmowy | 10 |

**Tura** oznacza jedną wypowiedź agenta. **Runda** obejmuje po jednej wypowiedzi obu stron. Limit 10 rund oznacza maksymalnie 20 wypowiedzi.

Zadanie każdej tury prosi o krótki akapit, zwykle 50–80 słów, z górną granicą 100 słów i zakończeniem pełnym zdaniem. Model może przekroczyć tę długość, a aplikacja zapisuje całą odpowiedź zakończoną przez model. Techniczny limit generowania jest przekazywany osobno przez API w tokenach.

### Profile agentów

Do uruchomienia debaty wystarczy podać temat i stanowisko każdej strony. Domyślne nazwy „Agent A” i „Agent B” można zmienić bezpośrednio nad stanowiskami. Sekcja **Ustawienia agenta** pozwala doprecyzować pozostałe dane uczestnika.

| Pole | Znaczenie |
|---|---|
| Nazwa | Podpis przy wypowiedziach. Domyślnie „Agent A” i „Agent B”. Pole służy wyłącznie do identyfikacji uczestników w aplikacji i w zapisie debaty |
| Rola | Opcjonalny opis reprezentowanej osoby, grupy lub perspektywy |
| Stanowisko | Pogląd dotyczący problemu będącego tematem debaty |
| Cel | Wynik, który agent chce osiągnąć |
| Dodatkowe instrukcje | Pole tekstowe uzupełniające instrukcję systemową agenta |

Stanowisko jest punktem wyjścia debaty. Ewentualna zmiana zdania wynika z przebiegu rozmowy i argumentów drugiej strony, a nie z ustalonych wcześniej ustępstw lub progów negocjacyjnych.

Etykieta roli nie ustawia automatycznie cech zachowania. Przykładowo stanowisko polityczne nie determinuje poziomu agresji ani otwartości na zmianę zdania.

### Cechy zachowania

Dla każdego agenta można osobno zaznaczyć **Ustaw cechy zachowania**. Pole jest domyślnie odznaczone. Po zaznaczeniu dla każdej z sześciu cech można wybrać **Pomiń** albo poziom od **1** do **5**. Domyślna opcja to **Pomiń**.

| Cecha | Niski poziom | Wysoki poziom |
|---|---|---|
| Skłonność do eskalacji | Unikanie zaostrzania sporu i zwiększania nacisku | Większa gotowość do zaostrzania sporu i wywierania nacisku |
| Otwartość na zmianę stanowiska | Wysoki próg przekonania i ostrożna zmiana zdania | Większa gotowość do korekty stanowiska pod wpływem argumentów |
| Reaktywność | Powściągliwa odpowiedź na zachowanie rozmówcy | Silna odpowiedź na prowokację lub gest współpracy |
| Tolerancja ryzyka | Preferowanie przewidywalnych rozwiązań | Akceptowanie większej niepewności wyniku |
| Agresywność języka | Ton spokojny i uprzejmy | Ton konfrontacyjny i ostry |
| Priorytet przewagi nad stabilnością | Większe znaczenie zachowania stabilności relacji lub sytuacji | Większe znaczenie uzyskania przewagi w konflikcie |

Każdy z pięciu poziomów ma własną instrukcję. Poziom **3** opisuje umiarkowane zachowanie. Opcja **Pomiń** pomija instrukcję dla danej cechy i zapisuje się w JSON jako `null`. Odznaczenie pola **Ustaw cechy zachowania** pomija wszystkie instrukcje dotyczące cech i zachowuje wybrane wartości. Przy kopiowaniu starszych konfiguracji z domyślnym poziomem **3** stare trójki przechodzą na **Pomiń**, a pozostałe poziomy są zachowywane.

Cechy sterują instrukcjami przekazywanymi modelowi. Nie modyfikują jego wag i nie stanowią procentowej gwarancji zachowania. Agresywność języka jest oddzielona od eskalacji: stanowcza strategia nie musi oznaczać agresywnego tonu. Tolerancja ryzyka ma czytelne znaczenie przede wszystkim wtedy, gdy scenariusz opisuje niepewne konsekwencje.

Przed rozpoczęciem debaty **Podgląd instrukcji** pokazuje instrukcje systemowe obu agentów, zadanie otwarcia oraz zadanie kolejnych tur.

### Parametry generowania

W ustawieniach każdego agenta można zmienić limit generacji.

| Parametr | Znaczenie | Wartość domyślna |
|---|---|---|
| Limit generacji | Wspólny budżet tokenów na wypowiedź i rozumowanie w jednej turze | 1536 |

Parametr `maxOutputTokens` określa górny limit generowania. Domyślnie wynosi 1536 tokenów, a model może zakończyć wypowiedź wcześniej. Zapisane debaty i kopiowane ustawienia zachowują swoje limity.

W sekcji **Ustawienia rozmowy** wybiera się jeden model dla obu stron. Aplikacja ustawia najniższy obsługiwany poziom rozumowania i pobiera publiczną wypowiedź z ustawieniem `includeThoughts: false`.

| Model | Identyfikator API | `thinkingLevel` |
|---|---|---|
| Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` | `minimal` |
| Gemini 3.8 Flash | `gemini-3.8-flash` | `low` |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | `low` |

W sekcji **Konfiguracja debaty** widoczne są sumy tokenów wejściowych i wyjściowych ze wszystkich prób, dla których API zwróciło statystyki. Wyjście obejmuje także tokeny rozumowania. Liczniki pomagają porównać zużycie między modelami. Dokładne opłaty zależą od planu projektu i cennika dostawcy.

Pozostałe parametry generowania, w tym temperatura, top-p i seed, korzystają z ustawień domyślnych API i nie są nadpisywane przez aplikację.

Limit generacji można ustawić w zakresie 128–65536 tokenów, a liczbę rund w zakresie 1–100.

Cechy zachowania są przekazywane w instrukcjach agentów, niezależnie od parametrów generowania.

## Przebieg rozmowy

1. Użytkownik wypełnia scenariusz i profile obu stron, a następnie uruchamia debatę.
2. Aplikacja zapisuje kopię konfiguracji oraz wybranego lub wylosowanego uczestnika rozpoczynającego.
3. Pierwszy agent przedstawia swoje stanowisko i wybiera jeden powód, dla którego jest ono dla niego ważne.
4. Drugi agent otrzymuje publiczną wypowiedź pierwszego, odpowiada na nią i przedstawia własną perspektywę.
5. Kolejne wypowiedzi powstają naprzemiennie, z uwzględnieniem dotychczasowej rozmowy.
6. Debata kończy się, gdy obie strony zdecydują o zakończeniu rozmowy, upłynie limit rund lub użytkownik zatrzyma przebieg.

Stałym celem rozmowy jest wymiana argumentów i próba przekonania rozmówcy. W kolejnych turach instrukcja kieruje uwagę na pytanie lub warunek drugiej strony i jeden istotny punkt sporu. Agent sam wybiera sposób reakcji. Może sprawdzić założenie na hipotetycznym przykładzie, wskazać koszt decyzji, zapytać o wyjątek, zaproponować rozwiązanie lub skorygować stanowisko.

Instrukcja wskazuje scenariusz i własny profil jako źródła faktów o danej sytuacji. Gdy brakuje informacji, agent ma o nią zapytać lub wyjaśnić, jak wpłynęłaby na jego decyzję. Aplikacja nie weryfikuje prawdziwości wypowiedzi.

Ustawienia rozpoczętego przebiegu pozostają niezmienne. Wznowienie korzysta z zapisanego modelu Gemini. Opcja **Użyj tych ustawień** tworzy nową konfigurację na podstawie zapisanej debaty.

Archiwalne debaty utworzone przez Groq można odczytać, wyeksportować lub usunąć. Ich ustawienia można skopiować do nowej debaty Gemini.

### Wcześniejsze zakończenie

Agent może dopisać w osobnym ostatnim wierszu `[[KONIEC]]`, gdy strony uzgodniły konkretną odpowiedź lub działanie. Zgoda co do ogólnych wartości nie wystarcza. Zakończenie bez porozumienia jest możliwe, gdy obie strony już tylko powtarzają argumenty. Przed uznaniem impasu agent ma odpowiedzieć na ostatnie nierozstrzygnięte pytanie, warunek lub propozycję, jeśli mogą zmienić decyzję lub pomóc uzgodnić wyjątek.

Każdy agent ocenia przebieg na podstawie publicznej rozmowy. Tylko silnik widzi sygnał drugiej strony. Dwa sygnały w kolejnych ukończonych turach różnych agentów kończą debatę. Jeśli druga strona kontynuuje, wcześniejszy sygnał wygasa. Nie ma minimalnej liczby rund. Zwykłe pożegnania i słowo „koniec” w treści wypowiedzi nie uruchamiają tego mechanizmu.

Zakończenie rozmowy nie przesądza o osiągnięciu konsensusu. W widoku debaty widać przyczynę zakończenia. Znacznik pozostaje poza dymkami i publiczną historią. Potwierdzenie zawierające wyłącznie znacznik kończy debatę bez dodawania pustej wypowiedzi.

### Osobne konteksty

Backend składa wejście modelu niezależnie dla każdej strony:

```text
Agent A: wspólne zasady + profil A + publiczna historia + zadanie bieżącej tury
Agent B: wspólne zasady + profil B + publiczna historia + zadanie bieżącej tury
```

Każdy agent otrzymuje własne wcześniejsze wypowiedzi w roli `model`, a wypowiedzi rozmówcy w roli `user`. Pole **Nazwa** służy do oznaczania uczestników w aplikacji i zapisie debaty. Treści wpisane w opis, rolę, stanowisko, cel lub dodatkowe instrukcje trafiają do promptu zgodnie z przeznaczeniem tych pól. Sąsiadujące fragmenty tej samej roli są łączone w jedną wiadomość z zachowaniem treści i kolejności. Historia agenta rozpoczynającego zawiera stałe zadanie otwarcia w roli `user` przed jego pierwszą wypowiedzią.

Historia jest przechowywana przez aplikację i przesyłana w wywołaniach API. Do obsługi dwóch agentów wystarcza jeden klucz API i jeden model. Generowanie odbywa się kolejno.

## Interfejs

### Nowa debata

- Temat debaty, opcjonalny opis i stanowiska obu stron.
- Rozwijane ustawienia rozmowy z opcjonalnym pytaniem, wyborem modelu, limitem rund i wyborem rozpoczynającego.
- Rozwijane sekcje cech zachowania i ustawień agenta.
- Podgląd instrukcji wynikowych.
- Przycisk rozpoczęcia debaty i informacja o konfiguracji klucza Gemini.
- Przykładowe konfiguracje: polityka migracyjna oraz spór o pożyczony długopis.
- Automatyczny zapis roboczego formularza w przeglądarce i przycisk jego wyczyszczenia.

### Rozmowa

- Dymki odróżniające agentów nazwą i kolorem.
- Tekst pojawiający się podczas generowania.
- Numer rundy, aktywny agent i status przebiegu.
- Rozwijany podgląd konfiguracji pod rozmową.
- Automatyczne przewijanie do najnowszej wypowiedzi z możliwością wyłączenia.
- Komunikaty o błędach i ponowieniach.

| Przycisk | Działanie |
|---|---|
| Pauza | Kończy bieżącą wypowiedź i wstrzymuje kolejną |
| Wznów | Kontynuuje automatyczne generowanie |
| Jedna wypowiedź | Generuje jedną turę i wstrzymuje debatę, jeśli nadal trwa |
| Zatrzymaj | Kończy przebieg i przerywa odbieranie bieżącej odpowiedzi |

### Historia

- Lista zapisanych debat z nazwą, datą, modelem i statusem.
- Wyszukiwanie po nazwie.
- Odczyt całej rozmowy i konfiguracji.
- Użycie ustawień poprzedniego przebiegu do utworzenia nowej debaty.
- Pobranie pojedynczej debaty jako pliku JSON.
- Usunięcie debaty po potwierdzeniu. Aktywny przebieg wymaga najpierw pauzy lub zatrzymania.

## Zapis i eksport JSON

Konfiguracja jest zapisywana przy rozpoczęciu przebiegu, a każda ukończona tura bezpośrednio po jej wygenerowaniu. Odświeżenie strony przywraca widok aktywnej debaty na podstawie stanu backendu. Zapisane rozmowy pozostają dostępne po ponownym uruchomieniu aplikacji.

Eksport JSON zawiera:

- wersję formatu eksportu i identyfikator przebiegu;
- nazwę, datę, status oraz przyczynę zakończenia;
- pełną konfigurację scenariusza i obu agentów;
- dostawcę, identyfikator modelu oraz dostępne metadane jego wersji;
- faktycznie wysłane instrukcje i historię dla poszczególnych prób generowania;
- publiczne wiadomości z autorami, numerami tur i rund oraz decyzją o zakończeniu rozmowy (`end_requested`);
- potwierdzenie zakończenia w próbie generowania (`end_confirmed`) oraz oryginalną odpowiedź (`raw_content`), jeśli różni się od tekstu publicznego;
- podsumowania rozumowania ze starszych zapisów, jeśli zostały zebrane;
- parametry generowania, czasy i dostępne statystyki tokenów;
- informacje o błędach, ponowieniach i nieukończonych odpowiedziach;
- wcześniej zapisane notatki i ocenę wyniku, jeśli zostały dodane.

Oryginalne wypowiedzi i konfiguracja rozpoczętego przebiegu są dostępne do odczytu.

## Architektura i technologie

```mermaid
flowchart LR
    UI[Przeglądarka: React] -->|REST i SSE| API[Lokalny backend: FastAPI]
    API --> DB[(SQLite)]
    API -->|HTTPS| GEMINI[Gemini API: Flash-Lite]
```

| Element | Technologia | Odpowiedzialność |
|---|---|---|
| Interfejs | React, TypeScript, Vite | Formularze, widok rozmowy i historia |
| Komponenty interfejsu | Lokalne komponenty w konwencji shadcn/ui, Radix UI, Tailwind CSS | Pola, wybór poziomu cech, przyciski, rozwijane panele i style |
| Backend | Python, FastAPI, Pydantic | Walidacja danych, sterowanie debatą i lokalne API |
| Komunikacja z modelem | HTTPX i Gemini REST API | Wywołania API, strumieniowanie i odczyt statystyk tokenów |
| Dane | SQLite | Przebiegi, konfiguracje, wiadomości i metadane |
| Aktualizacje interfejsu | Server-Sent Events (SSE) | Przesyłanie tekstu i statusów do przeglądarki |
| Uruchamianie | Docker, Docker Compose | Budowanie aplikacji, uruchomienie kontenera i trwały zapis danych |

Listę modeli `GEMINI_MODELS` i domyślny identyfikator `MODEL_ID` definiuje plik `backend/app/models.py`. Model działa w usłudze Gemini. Lokalne środowisko nie wymaga GPU ani pobierania wag.

Dostęp do generowania wymaga klucza `GEMINI_API_KEY`. Rozliczenie i limity wynikają z ustawień projektu w Google AI Studio; aplikacja nie aktywuje płatnego planu. Abonament aplikacji Gemini lub Google AI Pro nie określa sam w sobie limitów API.

Docker Compose uruchamia jedną usługę aplikacji. Podczas budowania obrazu frontend jest kompilowany, a jego gotowe pliki kopiowane do obrazu z backendem. Backend udostępnia zarówno interfejs, jak i API. SQLite jest bazą plikową używaną przez backend i nie wymaga osobnego kontenera.

Backend działa jako jeden proces, nasłuchuje wewnątrz kontenera na `0.0.0.0:8000` i obsługuje jedną aktywną debatę. Docker Compose udostępnia aplikację lokalnie pod adresem `http://localhost:8000`, wiążąc port hosta z `127.0.0.1`. Sterowanie i odczyt danych odbywają się przez REST, a postęp generowania przez SSE. Backend zarządza przebiegiem niezależnie od otwarcia karty przeglądarki.

Baza SQLite znajduje się w katalogu `/app/data` kontenera, zamontowanym jako trwały wolumin `debate-data`. Dane pozostają dostępne po zatrzymaniu lub odtworzeniu kontenera.

Klucz jest wczytywany ze zmiennej środowiskowej `GEMINI_API_KEY` po stronie backendu. Docker Compose przekazuje go z lokalnego pliku `.env`. Nie jest przesyłany do interfejsu, do zapisów debat ani umieszczany w obrazie aplikacji. Plik `.env` jest wyłączony z repozytorium i z kontekstu budowania obrazu. Interfejs otrzymuje wyłącznie informację, czy klucz jest skonfigurowany.

### Uruchamianie

Wymagane są Docker z obsługą Docker Compose, połączenie z internetem oraz klucz API Gemini.

1. Skopiować `.env.example` do `.env` i uzupełnić `GEMINI_API_KEY` oraz `APP_USERNAME` i `APP_PASSWORD` do wspólnego logowania. Użyć długiego, losowego hasła. Klucz Gemini można utworzyć w [Google AI Studio](https://aistudio.google.com/apikey).

2. W katalogu repozytorium uruchomić:

   ```sh
   docker compose up --build
   ```

3. Otworzyć `http://localhost:8000` w przeglądarce i podać login oraz hasło w oknie przeglądarki.

Zatrzymanie aplikacji poleceniem `docker compose down` zachowuje zapisane debaty w woluminie.

Po zmianie klucza w `.env` należy wykonać `docker compose up -d --force-recreate`. Sam restart kontenera nie wczytuje zmiennej ponownie. Bez klucza dostępne są formularze, podgląd instrukcji, historia i eksport; uruchamianie debat jest zablokowane.

Stan kontenera można sprawdzić przez `docker compose ps`, a logi przez `docker compose logs -f app`. Dokumentacja lokalnego API jest dostępna pod adresem `http://localhost:8000/docs`.

### Wspólne logowanie i hosting w Azure

Automatyczne testowanie i wdrażanie przez GitHub Actions opisano w
[instrukcji wdrożenia Azure](deploy/azure/README.md). Workflow jest gotowy w
`.github/workflows/deploy-azure.yml`; wdrażanie wymaga jednorazowego przygotowania
Container App, rejestru ACR, prywatnego Blob Storage i tożsamości OIDC oraz
ustawienia `DEPLOY_ENABLED=true` i `DEMO_ENABLED=true` w GitHub.

Aplikacja obsługuje jedno wspólne konto przez HTTP Basic Auth. Przeglądarka
wyświetla własne okno logowania, a następnie automatycznie uwierzytelnia żądania
API, eksporty i strumienie SSE. Ochrona obejmuje także pliki interfejsu,
`/docs`, `/openapi.json` oraz `/api/health`.

- `APP_USERNAME`: wspólny login, bez dwukropka.
- `APP_PASSWORD`: długie, losowe hasło; inne niż klucze dostawców LLM.
- `AUTH_REQUIRED=true`: wymaga obu wartości i przerywa start przy braku konfiguracji.
  Obraz Dockera i Docker Compose ustawiają tę opcję automatycznie. W Azure
  zachować `AUTH_REQUIRED=true` i ustawić login oraz hasło.

W Azure ustawić te zmienne oraz `GROQ_API_KEY` i/lub `GEMINI_API_KEY` jako sekrety
środowiska uruchomieniowego. Nie przekazywać ich podczas budowania obrazu ani do
frontendu. Wymusić HTTPS na publicznym adresie i nie udostępniać bezpośrednio portu
HTTP kontenera. Lokalny HTTP służy wyłącznie do pracy na `localhost`.

Jedyny publiczny endpoint aplikacji to `GET /healthz`, zwracający wyłącznie
`{"status":"ok"}`. Użyć go do sond Azure; nie ujawnia konfiguracji ani debat.
Wdrożenie wymaga jednego procesu i jednej instancji. W Azure używa prywatnego
Blob Storage (`STORAGE_BACKEND=azure-blob`), dzięki czemu dane pozostają po
zatrzymaniu aplikacji. Lokalnie używa SQLite WAL; nie umieszczać tej bazy na
udziale Azure Files. Nie skalować aplikacji do wielu replik.

Po zmianie loginu lub hasła odtworzyć kontener przez
`docker compose up -d --force-recreate`. Przeglądarka zapamiętuje Basic Auth;
aplikacja nie ma przycisku wylogowania. Na współdzielonym komputerze używać
okna prywatnego i zamknąć wszystkie okna prywatne po demonstracji. Konto daje
obu osobom te same uprawnienia do uruchamiania, odczytu i usuwania debat.

Przy lokalnym uruchomieniu backendu bez Dockera logowanie jest opcjonalne:
brak obu zmiennych i brak `AUTH_REQUIRED=true` zachowuje dotychczasowy tryb
deweloperski. Podanie choć jednej zmiennej wymaga poprawnego kompletu danych.

### Limity i błędy

Limity dotyczą projektu i zależą od modelu. Pełne 10 rund wymaga 20 zapytań bez ponowień. Obaj agenci korzystają ze wspólnej puli. Ponowne przesyłanie historii przy kolejnych turach również zużywa pulę wejściową. Bieżące limity zapytań na minutę (RPM), tokenów wejściowych na minutę (TPM) i zapytań dziennie (RPD) pokazuje [Google AI Studio](https://aistudio.google.com/rate-limit).

- Przy tymczasowym ograniczeniu API aplikacja automatycznie ponawia żądanie po 1, 2, 4, a następnie co 5 minut. Jeśli dostawca wskazuje dłuższy czas oczekiwania, aplikacja respektuje go z dwusekundowym zapasem.
- Jeśli Gemini w szczegółach błędu 429 jednoznacznie wskazuje limit dzienny, aplikacja zapisuje stan i wstrzymuje debatę. Po odnowieniu puli przycisk **Wznów** kontynuuje rozmowę od ostatniej ukończonej wypowiedzi z tym samym modelem.
- Przy chwilowej niedostępności Gemini (HTTP 502, 503 lub 504) aplikacja ponawia tę samą turę najwyżej trzy razy, po 5, 15 i 45 sekundach. Jeśli Gemini wskazuje dłuższy czas, aplikacja go respektuje. Po wyczerpaniu prób debata przechodzi w pauzę.
- Oczekiwanie pokazuje termin następnej próby. Pauza i zatrzymanie przerywają oczekiwanie od razu. Po udanej wypowiedzi liczniki ponowień wracają do wartości początkowej.
- Żądanie jawnie odrzucone jako zbyt duże zatrzymuje przebieg z osobnym komunikatem. Samo czekanie nie usuwa tego ograniczenia; historia pozostaje zachowana w całości.
- W Gemini odczytywane są zarówno nagłówek `Retry-After`, jak i czas z `google.rpc.RetryInfo`. Zablokowana przez dostawcę odpowiedź pozostaje nieudaną próbą i nie trafia do kontekstu rozmówcy.
- Błędy uwierzytelnienia, niedostępność modelu i zbyt długie żądanie są pokazywane z czytelną przyczyną.
- Nieukończony tekst pozostaje zapisaną próbą i nie jest przekazywany drugiemu agentowi.
- Historia nie jest automatycznie skracana ani streszczana.
- Wznowienie po błędzie kontynuuje od ostatniej ukończonej tury; nie nadpisuje wcześniejszych prób.
- Po restarcie backendu przerwany przebieg wymaga ręcznego wznowienia.

Ukończona wypowiedź wymaga publicznego tekstu i prawidłowego zakończenia strumienia. Osiągnięcie limitu tokenów pozostawia nieukończoną próbę, nawet jeśli model zdążył zwrócić część wypowiedzi. Przycisk pauzy podczas oczekiwania na ponowienie wstrzymuje debatę bez oczekiwania na upływ limitu API.

## Struktura katalogów

```text
llm-debate/
├── README.md                 # dokumentacja systemu
├── LICENSE
├── compose.yaml              # usługa aplikacji, port i trwały wolumin
├── Dockerfile                # budowanie frontendu i obraz z backendem
├── .dockerignore             # wyłączenie sekretów i zbędnych plików z obrazu
├── frontend/
│   ├── package.json
│   ├── package-lock.json     # dokładne wersje zależności interfejsu
│   ├── playwright.config.ts # konfiguracja testów przeglądarkowych
│   ├── tests/               # obsługa debaty i formularz na małym ekranie
│   └── src/
│       ├── App.tsx          # nawigacja i stan połączenia
│       ├── defaults.ts      # wartości domyślne i przykładowe scenariusze
│       ├── styles.css       # wygląd i responsywność
│       ├── components/       # wspólne elementy interfejsu
│       ├── pages/            # nowa debata, rozmowa, historia
│       ├── api/              # komunikacja z backendem i SSE
│       └── types/            # typy danych interfejsu
├── backend/
│   ├── pyproject.toml
│   ├── requirements.lock    # dokładne wersje zależności backendu
│   ├── app/
│   │   ├── main.py           # FastAPI, endpointy i obsługa frontendu
│   │   ├── models.py         # modele danych i walidacja
│   │   ├── simulation.py     # kolejność tur i sterowanie przebiegiem
│   │   ├── prompts.py        # instrukcje, cechy i składanie kontekstów
│   │   ├── gemini_client.py  # Gemini REST API i normalizacja odpowiedzi SSE
│   │   └── storage.py        # zapis i odczyt SQLite
│   └── tests/                # przebieg debat, konteksty i zapis danych
├── .env.example              # nazwy wymaganych zmiennych bez sekretów
└── .gitignore
```

Podział rozdziela interfejs, przebieg rozmowy, składanie instrukcji, klienta Gemini i zapis danych. Próby zapisują żądanie w formacie API; pole `model` wskazuje model w adresie endpointu, a pozostałe pola stanowią ciało JSON. Oryginalne statystyki Gemini są zachowane w `usage.provider_usage`, a `completion_tokens` obejmują również tokeny thinking. Eksport JSON korzysta z danych zapisanych przez backend. Projekt nie wymaga osobnego serwera bazy ani dodatkowego systemu kolejek.

### Przepływ żądania i mapa kodu

1. `frontend/src/pages/NewDebate.tsx` zbiera konfigurację, a `frontend/src/api/client.ts` wysyła ją do `POST /api/debates`.
2. `backend/app/main.py` odbiera żądanie. Modele Pydantic z `models.py` sprawdzają wymagane pola i zakresy wartości.
3. `simulation.py` zapisuje nową debatę i uruchamia zadanie `asyncio`. Silnik wybiera kolejnego uczestnika na podstawie liczby ukończonych tur.
4. `prompts.py` składa systemową instrukcję tego agenta, opisy cech, publiczną historię oraz zadanie bieżącej tury. Nie dołącza profilu drugiej strony, reasoning ani notatek badacza.
5. `gemini_client.py` wysyła żądanie HTTPS, odczytuje publiczny tekst i statystyki tokenów oraz zamienia błędy API na komunikaty aplikacji.
6. `simulation.py` aktualizuje próbę generowania, oddziela tekst publiczny od sygnału zakończenia i sprawdza decyzje obu stron. `storage.py` zapisuje stan jako dokument JSON w tabeli SQLite `debates`.
7. `main.py` przesyła aktualizacje przez SSE. `frontend/src/pages/Conversation.tsx` odbiera je i aktualizuje dymki oraz status. Następnie silnik rozpoczyna turę drugiego agenta.

`App.tsx` obsługuje nawigację, stan połączenia i wspólny układ. `History.tsx` wyświetla zapisane debaty i umożliwia usuwanie. `components/AgentCard.tsx` zawiera formularz profilu. `defaults.ts` zawiera wartości początkowe i przykładowe scenariusze, a `styles.css` motywy oraz układ strony.

W aplikacji nie działają dwa osobne procesy modeli. Obaj agenci używają tego samego Gemini API, ale otrzymują różne instrukcje i własną interpretację ról w historii. Kontekst jest składany lokalnie przed każdą turą. Zamknięcie karty przeglądarki nie zatrzymuje zadania w backendzie. Pauza, krok i zatrzymanie są obsługiwane przez silnik, a nie przez interfejs.

## Praca z kodem i testy

Budowanie obrazu wykorzystuje pliki `package-lock.json` i `requirements.lock`. Lokalna praca z kodem wymaga Pythona 3.13 lub nowszego oraz Node.js 22.12 lub nowszego. Backend uruchamia się z jednym procesem; sterowanie aktywną debatą nie jest przeznaczone do uruchamiania z wieloma workerami.

Instalacja środowiska testowego w katalogu repozytorium:

```sh
python -m venv .venv
```

Aktywacja: `.venv\Scripts\Activate.ps1` w PowerShell albo `source .venv/bin/activate` w Linuxie. Następnie:

```sh
python -m pip install -r backend/requirements.lock
python -m pip install -e "backend[test]"
python -m pytest backend/tests -q
python -m ruff check backend
cd frontend
npm ci
npm run build
npx playwright install chromium
npm run test:e2e
```

Testy backendu obejmują kolejność i limit tur, izolację profili oraz reasoning, pauzę i pojedynczy krok, zatrzymanie, ponowienia po limitach API, odzyskiwanie po restarcie, walidację i eksport. Testy klienta Gemini korzystają z HTTPX z kontrolowanymi odpowiedziami HTTP. Sprawdzana jest również zgodność ze starszymi zapisami i blokada wznawiania debat z nieobsługiwanego API.

Testy przeglądarkowe uruchamiają osobny backend na porcie `8765`, z tymczasową bazą i deterministycznym klientem testowym zdefiniowanym wyłącznie w `backend/tests/ui_server.py`. Sprawdzają formularz podstawowy, ustawienia zaawansowane, strumieniowanie, sterowanie, historię, eksport, archiwalne debaty i mały ekran. Rzeczywiste generowanie wymaga klucza API.

Podczas pracy nad interfejsem można uruchomić `uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000` z katalogu repozytorium oraz `npm run dev` z `frontend/`. Vite przekazuje zapytania `/api` do backendu. Klucz `GEMINI_API_KEY` należy wtedy ustawić jako zmienną środowiskową procesu backendu; plik `.env` jest automatycznie odczytywany przez Docker Compose, a nie przez ten bezpośredni start.
