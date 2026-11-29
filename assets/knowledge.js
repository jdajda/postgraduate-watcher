// Ręcznie utrzymywana wiedza dziedzinowa: kompetencje, role rynkowe, drzewko wyboru, słownik czatu.
// Przedmioty są przypisywane do kompetencji automatycznie – regułami (wyrażenia regularne na nazwie przedmiotu).
(function () {
  const DOMAINS = [
    { id: "prog", name: "Programowanie i wytwarzanie oprogramowania", short: "Programowanie" },
    { id: "data", name: "Dane i analityka", short: "Dane" },
    { id: "ai", name: "Sztuczna inteligencja", short: "AI" },
    { id: "sec", name: "Bezpieczeństwo", short: "Bezpieczeństwo" },
    { id: "infra", name: "Infrastruktura, sieci i chmura", short: "Infrastruktura" },
    { id: "biz", name: "Biznes, produkt i procesy", short: "Biznes" },
    { id: "dom", name: "Prawo, domena i projekt dyplomowy", short: "Prawo i domena" },
  ];

  // [id, domena, nazwa, regex]
  const C = [
    ["prog.basics", "prog", "Podstawy programowania i algorytmy", /wprowadzenie do programowania|wstęp do informatyki|języki i technologie programowania|języki programowania w data science/],
    ["prog.python", "prog", "Python", /python/],
    ["prog.r", "prog", "Język R", /\(r\)|: r\b|język[a]? r\b|tidyverse/],
    ["prog.java", "prog", "Java i techniki obiektowe", /java|techniki obiektowe/],
    ["prog.web", "prog", "Aplikacje webowe", /webow|aplikacji internetowych/],
    ["prog.se", "prog", "Inżynieria oprogramowania", /inżynieri[ai] oprogramowania|systemów rozproszonych|pracownia projektowa|testy integracyjne/],
    ["prog.abap", "prog", "SAP ABAP", /abap|programowanie dialogowe|opensql|wydruków|rozszerzeń i modyfikacje|lista alv|zaawansowane techniki programowania|inżynierii oprogramowania dla sap/],

    ["data.sql", "data", "Bazy danych i SQL", /baz[ay]? danych|bazami danych|sql|bazodanow|schematy|sbd\b/],
    ["data.nosql", "data", "Bazy NoSQL", /nosql/],
    ["data.dwh", "data", "Hurtownie danych i BI", /hurtowni|business intelligence|business warehouse|systemy analizy biznesowej|raportowanie danych/],
    ["data.stats", "data", "Statystyka i matematyka", /statysty|rachunek macierzowy|wnioskowania/],
    ["data.eda", "data", "Eksploracja i analiza danych", /eksploracja|analiz[ay] danych|data science|drzewa decyzyjne|pozyskiwanie danych|zastosowania analizy/],
    ["data.big", "data", "Big Data", /dużych zbiorów|spark/],
    ["data.viz", "data", "Wizualizacja i storytelling", /wizualizac|storytelling|prezentacja wyników/],
    ["data.eng", "data", "Inżynieria danych i ETL", /inżynieri[ai] danych|techniki przetwarzania danych|ekstrakcja danych/],
    ["data.geo", "data", "Dane przestrzenne i geograficzne", /przestrzenn|geograficzn/],
    ["data.text", "data", "Analiza tekstu i NLP", /tekstow|języka naturalnego|jezyka naturalnego|sieci społeczne/],

    ["ai.ml", "ai", "Uczenie maszynowe", /uczenie maszynowe|uczenia maszynowego|metody sztucznej inteligencji|prognozowanie|predykcyjn|inteligentne systemy wiedzy|hackathon|drzewa decyzyjne/],
    ["ai.dl", "ai", "Sieci neuronowe i deep learning", /neuronow|głębokie/],
    ["ai.genai", "ai", "Generatywna AI, LLM i agenci", /modeli językowych|agentow|prototypowanie produktów ai/],
    ["ai.eng", "ai", "Inżynieria systemów AI / MLOps", /procesów uczenia maszynowego|w systemach sztucznej inteligencji|ewaluacja, metryki/],
    ["ai.vision", "ai", "Analiza obrazów", /obraz|radiologi/],
    ["ai.gov", "ai", "Prawo, etyka i governance AI", /prawne aspekty (systemów )?sztucznej|governance ai|ryzyka produktów ai|etyczne aspekty analizy/],
    ["ai.product", "ai", "AI w produktach i biznesie", /ai product|produktów ai|nowoczesne technologie w biznesie|projektów medycznych|systemy agentowe/],

    ["sec.net", "sec", "Bezpieczeństwo sieci i systemów", /bezpieczeństwo (sieci|systemów)|bezpieczeństwo infrastruktury|testowanie bezpieczeństwa/],
    ["sec.app", "sec", "Bezpieczeństwo aplikacji i baz danych", /bezpieczeństwo baz|aplikacji www/],
    ["sec.cloud", "sec", "Bezpieczeństwo chmury", /bezpieczeństwo w chmurze/],
    ["sec.forensic", "sec", "Informatyka śledcza i dowody cyfrowe", /śledcz|zabezpieczenie dowodów|dochodzeń w sieci/],
    ["sec.cybercrime", "sec", "Cyberprzestępczość", /cyberprzestęp/],
    ["sec.isms", "sec", "Zarządzanie bezpieczeństwem informacji", /bezpieczeństwem informacji|bezpieczeństwo informacji|podstawy cyberbezpieczeństwa/],
    ["sec.risk", "sec", "Ryzyko, incydenty i ciągłość działania", /ryzyk|ciągłość|kryzys|incydent/],
    ["sec.corp", "sec", "Bezpieczeństwo korporacyjne i fizyczne", /ochrona fizyczna|szpiegostwo|wywiad|przestępczość gospodarcza|przestępstw gospodarczych|w kontekście bezpieczeństwa|bezpieczeństwa organizacji/],
    ["sec.intel", "sec", "Analiza informacji, OSINT i analiza kryminalna", /analiz[ay] informacji|wiarygodność|kryminaln|analizy strategicznej|weryfikacja informacji|pracy analitycznej|czynności analitycznych|dochodzeń w sieci|analiza geograficzna/],

    ["infra.net", "infra", "Sieci komputerowe", /^sieci komputerowe|infrastrukturą sieciową|infrastruktury sieciowej|sieci komputerowych/],
    ["infra.cloud", "infra", "Chmura obliczeniowa", /chmur|amazon|sap hana|saas/],
    ["infra.auto", "infra", "Automatyzacja infrastruktury (IaC)", /automatyzacja zarządzania/],
    ["infra.sys", "infra", "Systemy komputerowe i administracja", /współczesne systemy komputerowe|systemów i sieci komputerowych|systemy zarządzania bazami/],

    ["biz.req", "biz", "Analiza i inżynieria wymagań", /wymagań/],
    ["biz.bpm", "biz", "Procesy biznesowe (BPMN, Signavio)", /procesów biznesowych|procesami biznesowymi|bpmn|signavio|^proces/],
    ["biz.product", "biz", "Zarządzanie produktem", /product|produktów cyfrowych|produktów ai/],
    ["biz.ux", "biz", "UX / UI", /\bux\b|zorientowanych na użytkownika/],
    ["biz.agile", "biz", "Metodyki zwinne i praca zespołowa", /zwinne|pracownia projektowa|warsztaty projektowe|hackathon/],
    ["biz.pm", "biz", "Zarządzanie projektami", /zarządzani[ae] projekt|projektami wdrożeniowymi|projektów medycznych/],
    ["biz.erp", "biz", "Systemy ERP / SAP", /\berp\b|sap|s\/4/],
    ["biz.analytics", "biz", "Analityka biznesowa", /w biznesie|biznesow|w środowisku biznesowym/],

    ["dom.law", "dom", "Prawo i regulacje (RODO, NIS2, AI Act)", /prawn/],
    ["dom.health", "dom", "Ochrona zdrowia i dane medyczne", /medyczn|zdrowia|radiologi|interoperacyjności/],
    ["dom.soc", "dom", "Etyka, psychologia, aspekty społeczne", /etyczne|społeczne|psychologia|zasobami ludzkimi/],
    ["dom.thesis", "dom", "Projekt i seminarium dyplomowe", /dyplom|seminarium/],
  ];
  const COMPETENCIES = C.map(([id, domain, name, rx]) => ({ id, domain, name, rx }));

  // Role rynkowe: need = kompetencje niezbędne, nice = przydatne
  const ROLES = [
    { id: "po", group: "Produkt i analiza", name: "Product Owner", desc: "Odpowiada za wartość produktu, backlog i współpracę biznesu z zespołem.", need: ["biz.product", "biz.req", "biz.agile"], nice: ["biz.ux", "ai.product", "biz.bpm", "data.viz"] },
    { id: "pm-ai", group: "Produkt i analiza", name: "Product Manager (AI)", desc: "Kształtuje strategię produktów cyfrowych wykorzystujących AI.", need: ["biz.product", "ai.product", "biz.ux"], nice: ["ai.gov", "ai.genai", "data.viz", "biz.req"] },
    { id: "ba", group: "Produkt i analiza", name: "Analityk biznesowy", desc: "Zbiera i modeluje wymagania oraz procesy biznesowe.", need: ["biz.req", "biz.bpm"], nice: ["data.sql", "biz.ux", "biz.erp", "data.viz"] },
    { id: "sa", group: "Produkt i analiza", name: "Analityk systemowy", desc: "Tłumaczy wymagania na model systemu i specyfikację dla programistów.", need: ["biz.req", "prog.se", "data.sql"], nice: ["biz.bpm", "prog.java", "biz.ux"] },
    { id: "ux", group: "Produkt i analiza", name: "Projektant UX/UI", desc: "Projektuje doświadczenia i interfejsy produktów cyfrowych.", need: ["biz.ux"], nice: ["biz.product", "biz.req", "data.viz"] },
    { id: "pmit", group: "Produkt i analiza", name: "Project Manager IT", desc: "Prowadzi projekty IT – zakres, harmonogram, ryzyka, zespół.", need: ["biz.pm", "biz.agile"], nice: ["prog.se", "biz.req", "sec.risk"] },

    { id: "dev", group: "Wytwarzanie oprogramowania", name: "Programista (Java / web)", desc: "Tworzy aplikacje backend i frontend.", need: ["prog.basics", "prog.java", "prog.web", "data.sql"], nice: ["prog.se", "biz.agile"] },
    { id: "qa", group: "Wytwarzanie oprogramowania", name: "Tester / QA", desc: "Weryfikuje jakość oprogramowania, automatyzuje testy.", need: ["prog.se", "prog.basics"], nice: ["biz.req", "prog.java", "data.sql"] },
    { id: "abap", group: "Wytwarzanie oprogramowania", name: "Programista SAP ABAP", desc: "Rozwija i rozszerza systemy SAP S/4HANA.", need: ["prog.abap", "biz.erp"], nice: ["data.sql"] },
    { id: "sap", group: "Wytwarzanie oprogramowania", name: "Konsultant SAP / ERP", desc: "Konfiguruje i wdraża moduły ERP w procesach firmy.", need: ["biz.erp", "biz.bpm"], nice: ["biz.pm", "data.dwh"] },

    { id: "da", group: "Dane i AI", name: "Analityk danych", desc: "Przygotowuje, analizuje i wizualizuje dane wspierając decyzje.", need: ["data.sql", "data.stats", "data.eda", "data.viz"], nice: ["prog.python", "prog.r", "biz.analytics"] },
    { id: "ds", group: "Dane i AI", name: "Data Scientist", desc: "Buduje modele predykcyjne i wyciąga wnioski z danych.", need: ["prog.python", "data.stats", "ai.ml", "data.eda"], nice: ["ai.dl", "data.big", "data.text", "prog.r"] },
    { id: "de", group: "Dane i AI", name: "Data Engineer", desc: "Projektuje przepływy danych, hurtownie i przetwarzanie Big Data.", need: ["data.sql", "data.eng", "data.big", "data.dwh"], nice: ["infra.cloud", "prog.python", "data.nosql"] },
    { id: "bi", group: "Dane i AI", name: "Analityk / Developer BI", desc: "Tworzy raporty, kokpity menedżerskie i modele hurtowni.", need: ["data.dwh", "data.sql", "data.viz"], nice: ["biz.erp", "biz.analytics"] },
    { id: "dba", group: "Dane i AI", name: "Projektant / administrator baz danych", desc: "Projektuje, utrzymuje i zabezpiecza bazy danych.", need: ["data.sql", "data.nosql"], nice: ["sec.app", "infra.sys", "data.dwh"] },
    { id: "mle", group: "Dane i AI", name: "ML Engineer / MLOps", desc: "Wdraża i utrzymuje modele ML w produkcji.", need: ["ai.ml", "ai.eng", "prog.python"], nice: ["prog.se", "infra.cloud", "ai.dl"] },
    { id: "aie", group: "Dane i AI", name: "AI Engineer (LLM, agenci)", desc: "Buduje systemy wykorzystujące modele językowe i agentów.", need: ["ai.genai", "ai.eng", "prog.python"], nice: ["prog.web", "ai.gov", "prog.se"] },
    { id: "biz-ai", group: "Dane i AI", name: "Menedżer data-driven", desc: "Podejmuje decyzje w oparciu o dane i rozumie możliwości AI.", need: ["biz.analytics", "data.viz"], nice: ["data.eda", "ai.product", "ai.genai"] },

    { id: "soc", group: "Bezpieczeństwo", name: "Specjalista ds. cyberbezpieczeństwa", desc: "Zabezpiecza systemy, monitoruje i reaguje na incydenty.", need: ["sec.net", "sec.app", "sec.risk"], nice: ["sec.forensic", "infra.net", "prog.python"] },
    { id: "pentest", group: "Bezpieczeństwo", name: "Pentester", desc: "Testuje odporność systemów i sieci na ataki.", need: ["sec.net", "sec.app"], nice: ["infra.net", "prog.python"] },
    { id: "forensic", group: "Bezpieczeństwo", name: "Specjalista informatyki śledczej", desc: "Zabezpiecza i analizuje dowody cyfrowe.", need: ["sec.forensic", "sec.cybercrime"], nice: ["sec.intel", "dom.law"] },
    { id: "crim", group: "Bezpieczeństwo", name: "Analityk kryminalny / OSINT", desc: "Analizuje informacje i powiązania na potrzeby służb i biznesu.", need: ["sec.intel"], nice: ["data.sql", "data.geo", "data.viz", "sec.forensic"] },
    { id: "ciso", group: "Bezpieczeństwo", name: "Menedżer bezpieczeństwa (CISO)", desc: "Kształtuje politykę bezpieczeństwa organizacji.", need: ["sec.isms", "sec.risk", "dom.law"], nice: ["sec.corp", "sec.net"] },
    { id: "compliance", group: "Bezpieczeństwo", name: "Risk / Compliance Officer", desc: "Zarządza ryzykiem i zgodnością z regulacjami.", need: ["sec.risk", "dom.law"], nice: ["sec.isms", "sec.corp"] },

    { id: "netadm", group: "Infrastruktura", name: "Administrator sieci", desc: "Projektuje i utrzymuje sieci komputerowe.", need: ["infra.net", "sec.net"], nice: ["infra.auto", "infra.sys"] },
    { id: "cloud", group: "Infrastruktura", name: "Cloud / DevOps Engineer", desc: "Buduje i automatyzuje infrastrukturę chmurową.", need: ["infra.cloud", "infra.auto"], nice: ["infra.net", "sec.cloud", "prog.python"] },

    { id: "health", group: "Branżowe", name: "Koordynator AI w ochronie zdrowia", desc: "Wdraża rozwiązania AI w placówkach medycznych.", need: ["dom.health", "ai.product"], nice: ["ai.gov", "ai.genai", "ai.vision"] },
    { id: "aigov", group: "Branżowe", name: "Specjalista AI Governance", desc: "Dba o zgodne z prawem i etyczne wykorzystanie AI.", need: ["ai.gov", "dom.law"], nice: ["sec.risk", "ai.product"] },
  ];

  // Profile kierunków (ręcznie): obszar, próg wejścia, nastawienie techniczne, grupy odbiorców
  const PROFILES = {
    ads: { area: "Dane", level: "start", tech: 2, audience: ["IT", "przebranżowienie", "analitycy"], pitch: "Pełna ścieżka analityka danych: Python, SQL, statystyka, ML, Spark, wizualizacja." },
    padb: { area: "Dane", level: "start", tech: 1, audience: ["biznes", "marketing", "przebranżowienie"], pitch: "Analityka danych dla osób bez wykształcenia IT – R, Python, ML i storytelling w biznesie." },
    umad: { area: "AI", level: "zaawansowany", tech: 3, audience: ["analitycy", "programiści", "Data Science"], pitch: "Zaawansowane uczenie maszynowe i deep learning dla osób znających już podstawy analizy danych." },
    iissi: { area: "AI", level: "zaawansowany", tech: 3, audience: ["programiści", "ML"], pitch: "Inżynieria kompletnych systemów AI – od architektury i danych po MLOps." },
    plai: { area: "Produkt", level: "start", tech: 1, audience: ["PO/PM", "analitycy biznesowi", "UX"], pitch: "Praca produktowa z AI: discovery, wymagania, UX/UI, prototypowanie, agile, governance AI." },
    sism: { area: "AI", level: "start", tech: 1, audience: ["lekarze", "menedżerowie ochrony zdrowia"], pitch: "AI w praktyce ochrony zdrowia – LLM, agenci, standardy, prawo; ścieżka kliniczna lub administracyjna." },
    mwo: { area: "Oprogramowanie", level: "start", tech: 2, audience: ["przebranżowienie", "PM/koordynatorzy IT"], pitch: "Proces wytwarzania oprogramowania w praktyce: Java, bazy danych, web, inżynieria oprogramowania, Scrum." },
    sbd: { area: "Dane", level: "start", tech: 2, audience: ["IT", "analitycy"], pitch: "Projektowanie i eksploatacja baz danych: SQL, PL/SQL, NoSQL, hurtownie, eksploracja danych." },
    erp: { area: "Biznes", level: "start", tech: 2, audience: ["biznes", "konsultanci", "programiści"], pitch: "SAP S/4HANA w trzech ścieżkach: procesy ERP, programowanie ABAP lub analityka BI." },
    coisk: { area: "Infrastruktura", level: "średni", tech: 3, audience: ["administratorzy", "przebranżowienie"], pitch: "Sieci (CCNA) i chmura AWS z automatyzacją i bezpieczeństwem – 80% zajęć praktycznych." },
    cwp: { area: "Bezpieczeństwo", level: "start", tech: 2, audience: ["IT", "służby", "kadra zarządzająca"], pitch: "Cyberbezpieczeństwo praktyczne z 4 profilami w II semestrze: administracja, zarządzanie, infrastruktura, informacja." },
    ak: { area: "Bezpieczeństwo", level: "start", tech: 1, audience: ["służby", "compliance", "analitycy"], pitch: "Analiza kryminalna, OSINT, informatyka śledcza i praca z bazami danych w procesach wykrywczych." },
    zzbp: { area: "Bezpieczeństwo", level: "start", tech: 1, audience: ["menedżerowie", "compliance", "HR/audyt"], pitch: "Zintegrowane bezpieczeństwo organizacji: ryzyko, ciągłość działania, NIS2/DORA, ochrona informacji i fizyczna." },
  };

  // Drzewko wyboru studiów
  const TREE = {
    id: "root", q: "Czym chcesz się zajmować po studiach?", options: [
      { label: "Danymi i analityką", icon: "📊", next: {
        q: "Jak wygląda Twoje doświadczenie z programowaniem i statystyką?", options: [
          { label: "Nie programuję, pracuję w biznesie", result: ["padb", "ads"], why: "Program zakłada brak wykształcenia IT i uczy analityki od podstaw w kontekście biznesowym." },
          { label: "Podstawy, chcę zostać analitykiem / data scientist", result: ["ads", "padb"], why: "Najszersza ścieżka: Python, SQL, statystyka, ML i Big Data, w trybie online lub hybrydowym." },
          { label: "Programuję i znam statystykę – chcę zaawansowane ML", result: ["umad", "iissi"], why: "Kierunek zaawansowany: sieci neuronowe, NLP, Big Data – wymaga podstaw Pythona/R." },
          { label: "Chcę projektować bazy danych i hurtownie", result: ["sbd", "erp"], why: "Najwięcej godzin SQL, PL/SQL, NoSQL i hurtowni danych w ofercie." },
          { label: "Raportowanie i BI w systemach ERP", result: ["erp", "sbd"], why: "Ścieżka C (Analiza biznesowa w ERP i BI) uczy hurtowni, kokpitów i raportowania w SAP." },
        ] } },
      { label: "Sztuczną inteligencją", icon: "🤖", next: {
        q: "W jakiej roli chcesz pracować z AI?", options: [
          { label: "Budować systemy AI jako inżynier", result: ["iissi", "umad"], why: "Cykl życia systemu AI: architektura, inżynieria danych, MLOps – dla osób programujących." },
          { label: "Trenować modele ML na danych", result: ["umad", "ads"], why: "Najwięcej godzin uczenia maszynowego, deep learningu i NLP." },
          { label: "Wykorzystywać AI w produktach cyfrowych", result: ["plai", "iissi"], why: "AI Product Strategy, prototypowanie produktów AI, ewaluacja i governance AI." },
          { label: "Wdrażać AI w ochronie zdrowia", result: ["sism", "plai"], why: "Jedyny kierunek dedykowany sektorowi medycznemu (ścieżka kliniczna i administracyjna)." },
        ] } },
      { label: "Tworzeniem oprogramowania", icon: "💻", next: {
        q: "Od czego zaczynasz?", options: [
          { label: "Zaczynam przygodę z programowaniem", result: ["mwo", "sbd"], why: "Od wprowadzenia do programowania przez Javę, bazy danych do aplikacji webowych i Scruma." },
          { label: "Chcę programować w ekosystemie SAP (ABAP)", result: ["erp"], why: "Ścieżka B: ABAP, OpenSQL, rozszerzenia SAP, SAP HANA." },
          { label: "Programuję – chcę budować systemy z AI", result: ["iissi", "umad"], why: "Łączy inżynierię oprogramowania z metodami AI i MLOps." },
          { label: "Chcę specjalizować się w bazach danych", result: ["sbd", "mwo"], why: "Specjalizacja bazodanowa: SQL, proceduralny SQL, NoSQL, projekt dyplomowy." },
        ] } },
      { label: "Produktem, wymaganiami i procesami", icon: "🧭", next: {
        q: "Co najbardziej Cię interesuje?", options: [
          { label: "Rola Product Ownera / Product Managera", result: ["plai", "mwo"], why: "Product Discovery, inżynieria wymagań, UX/UI, metody zwinne i AI w produkcie." },
          { label: "Procesy biznesowe w systemach ERP", result: ["erp", "plai"], why: "Ścieżka A: procesy finansowe, logistyczne, produkcyjne w SAP S/4HANA i Signavio." },
          { label: "Decyzje oparte na danych", result: ["padb", "plai"], why: "Analityka biznesowa, wizualizacja i storytelling bez wymagań programistycznych." },
          { label: "Zarządzanie projektami IT", result: ["mwo", "plai"], why: "Zrozumienie procesu wytwarzania oprogramowania i pracy zespołów IT." },
        ] } },
      { label: "Bezpieczeństwem", icon: "🛡️", next: {
        q: "Jaki obszar bezpieczeństwa?", options: [
          { label: "Techniczne – sieci, systemy, aplikacje", result: ["cwp", "coisk"], why: "Laboratoria z bezpieczeństwa sieci, baz danych i aplikacji; profile Administracja / Infrastruktura." },
          { label: "Zarządcze – ryzyko, polityki, regulacje", result: ["zzbp", "cwp"], why: "Ryzyko, ciągłość działania, NIS2/DORA/ISO, incydenty; CwP ma profil Zarządzanie." },
          { label: "Śledcze – dowody, analiza informacji, OSINT", result: ["ak", "cwp"], why: "Analiza kryminalna, dochodzenia w internecie, informatyka śledcza." },
        ] } },
      { label: "Sieciami i chmurą", icon: "☁️", next: {
        q: "Na czym chcesz się skupić?", options: [
          { label: "Sieci i chmura AWS (certyfikacje CCNA / AWS)", result: ["coisk"], why: "Jedyny kierunek z intensywnymi laboratoriami sieciowymi i AWS." },
          { label: "Bezpieczeństwo infrastruktury", result: ["cwp", "coisk"], why: "Profil Bezpieczeństwo infrastruktury oraz testy bezpieczeństwa sieci." },
          { label: "Bazy danych w chmurze", result: ["sbd", "coisk"], why: "Systemy bazodanowe, NoSQL i elementy rozwiązań chmurowych." },
        ] } },
    ],
  };

  // Słownik czatu: rdzenie słów -> kompetencje / role / kierunki / ograniczenia
  const SYNONYMS = [
    { k: ["dane", "danych", "analiz", "analityk", "excel", "raport"], comp: ["data.eda", "data.viz", "data.sql"] },
    { k: ["sql", "baz", "bazy", "oracle", "postgres"], comp: ["data.sql"] },
    { k: ["nosql", "mongo"], comp: ["data.nosql"] },
    { k: ["hurtown", "dwh", "etl", "bi ", "power bi", "kokpit", "dashboard"], comp: ["data.dwh", "data.eng"] },
    { k: ["statyst", "matemat"], comp: ["data.stats"] },
    { k: ["big data", "spark", "duże zbiory"], comp: ["data.big"] },
    { k: ["wizualiz", "storytell", "wykres"], comp: ["data.viz"] },
    { k: ["python"], comp: ["prog.python"] },
    { k: [" r ", "języka r", "język r", "tidyverse"], comp: ["prog.r"] },
    { k: ["java", "obiekt"], comp: ["prog.java"] },
    { k: ["program", "kodow", "developer", "deweloper", "koder"], comp: ["prog.basics", "prog.se"] },
    { k: ["web", "front", "react", "spring", "aplikacj"], comp: ["prog.web"] },
    { k: ["test", "qa"], comp: ["prog.se"] },
    { k: ["abap"], comp: ["prog.abap"] },
    { k: ["sap", "erp", "s/4", "hana"], comp: ["biz.erp"] },
    { k: ["ai", "sztuczn", "si "], comp: ["ai.ml", "ai.genai"] },
    { k: ["ml", "uczenie maszyn", "machine learning", "model"], comp: ["ai.ml"] },
    { k: ["deep", "neuron", "głębok"], comp: ["ai.dl"] },
    { k: ["llm", "chatgpt", "gpt", "czat", "agent", "genai", "generatyw", "prompt", "językow"], comp: ["ai.genai"] },
    { k: ["mlops", "wdrażanie modeli", "produkcj"], comp: ["ai.eng"] },
    { k: ["nlp", "tekst"], comp: ["data.text"] },
    { k: ["obraz", "wizja", "radiolog"], comp: ["ai.vision"] },
    { k: ["etyk", "governance", "ai act"], comp: ["ai.gov"] },
    { k: ["bezpiecz", "security", "cyber", "haker", "hacker", "atak"], comp: ["sec.net", "sec.app", "sec.isms"] },
    { k: ["pentest", "testy penetr", "ethical"], comp: ["sec.net", "sec.app"] },
    { k: ["śledcz", "forensic", "dowod", "dowód"], comp: ["sec.forensic"] },
    { k: ["osint", "kryminal", "policj", "służb", "wywiad", "dochodzen"], comp: ["sec.intel"] },
    { k: ["ryzyk", "ciągłoś", "kryzys", "incydent"], comp: ["sec.risk"] },
    { k: ["nis2", "dora", "iso", "rodo", "complian", "prawo", "prawn", "regulac"], comp: ["dom.law", "sec.risk"] },
    { k: ["sieci", "sieć", "cisco", "ccna", "router"], comp: ["infra.net"] },
    { k: ["chmur", "cloud", "aws", "amazon"], comp: ["infra.cloud"] },
    { k: ["devops", "automatyz", "terraform", "ansible"], comp: ["infra.auto"] },
    { k: ["wymaga", "specyfik"], comp: ["biz.req"] },
    { k: ["proces", "bpmn", "signavio"], comp: ["biz.bpm"] },
    { k: ["produkt", "product"], comp: ["biz.product"] },
    { k: ["ux", "ui", "user experience", "projektowanie interf"], comp: ["biz.ux"] },
    { k: ["scrum", "agile", "zwinn"], comp: ["biz.agile"] },
    { k: ["projekt", "kierown", "manager", "menedżer", "menadżer"], comp: ["biz.pm"] },
    { k: ["biznes", "firm", "marketing", "sprzeda"], comp: ["biz.analytics"] },
    { k: ["medycy", "lekarz", "szpital", "zdrow", "pacjent", "klinik"], comp: ["dom.health"] },
  ];
  const ROLE_WORDS = [
    { k: ["product owner", "po "], role: "po" }, { k: ["product manager", "produkt manager"], role: "pm-ai" },
    { k: ["analityk biznes", "business analyst"], role: "ba" }, { k: ["analityk system"], role: "sa" },
    { k: ["ux", "ui designer", "projektant"], role: "ux" }, { k: ["project manager", "kierownik projekt"], role: "pmit" },
    { k: ["programist", "developer", "deweloper"], role: "dev" }, { k: ["tester", "qa"], role: "qa" },
    { k: ["abap"], role: "abap" }, { k: ["konsultant sap", "konsultant erp"], role: "sap" },
    { k: ["analityk danych", "data analyst"], role: "da" }, { k: ["data scien"], role: "ds" },
    { k: ["data engineer", "inżynier danych"], role: "de" }, { k: [" bi ", "business intelligence"], role: "bi" },
    { k: ["dba", "administrator baz"], role: "dba" }, { k: ["ml engineer", "mlops"], role: "mle" },
    { k: ["ai engineer", "inżynier ai", "inżynier si"], role: "aie" },
    { k: ["pentest"], role: "pentest" }, { k: ["soc", "specjalista ds. cyber", "specjalista cyber"], role: "soc" },
    { k: ["śledcz", "forensic"], role: "forensic" }, { k: ["analityk kryminal", "osint"], role: "crim" },
    { k: ["ciso", "menedżer bezpiecz"], role: "ciso" }, { k: ["compliance", "risk officer"], role: "compliance" },
    { k: ["administrator sieci", "sieciowiec"], role: "netadm" }, { k: ["devops", "cloud engineer", "inżynier chmury"], role: "cloud" },
    { k: ["koordynator ai", "lekarz"], role: "health" }, { k: ["governance"], role: "aigov" },
  ];

  window.KNOWLEDGE = { DOMAINS, COMPETENCIES, ROLES, PROFILES, TREE, SYNONYMS, ROLE_WORDS };
})();
