# Hraní s kamarádem

Až čtyři lidé (a počítačoví hráči) přes internet. Každý prohlížeč počítá celou hru, server jen řadí rozkazy.

## Jednorázové nastavení

### 1. Server na Renderu (zdarma)

1. Na <https://dashboard.render.com> se přihlas přes GitHub.
2. **New → Blueprint**, u repozitáře `Zdendaa/realmsOfEternia` klikni **Connect**, větev `main`.
3. **Deploy Blueprint**. Vše potřebné je v `render.yaml` (Frankfurt, plán Free, proměnné `NODE_VERSION` a `ALLOWED_ORIGINS`).
4. Počkej na stav **Live** a zkopíruj adresu služby, např. `https://realms-of-eternia-server.onrender.com`.
5. Ověř: `<adresa>/health` vrátí `{"ok":true}`.

### 2. Klient na Vercelu

1. Projekt → **Settings → Environment Variables**: přidej `VITE_SERVER_URL` = `wss://<adresa služby bez https://>` pro **Production**.
2. **Deployments** → u posledního nasazení **⋯ → Redeploy** (proměnná se zapéká do buildu).
3. V hlavním menu hry se objeví **Multiplayer**.

## Hraní

Na stránce **Multiplayer** si nejdřív napiš přezdívku.

1. Ty: **Multiplayer → Host a game → Copy invite link**, pošli odkaz kamarádovi. Jako hostitel můžeš v lobby zapnout **Neutral raids** (vlny kostlivců na Four Corners a Shrine Isles); ve výchozím stavu jsou vypnuté.
2. Kamarád: otevře odkaz → **Join** → vybere si národ a barvu → **Ready**.
3. Ty: vybereš mapu, týmy, počítačové hráče → **Start match**.

Po 15 minutách nečinnosti server usne; první připojení ho budí asi minutu („Waking the server…“).

## Veřejné hry

- Hostitel v lobby zaškrtne **Public game**. Hra se pak ukáže ostatním v seznamu **Open games** (mapa, hráči, národy, týmy, obtížnost počítače, raids) a přidají se kliknutím na **Join**. Jinak se dá připojit jen kódem nebo odkazem.
- Hostitel může hráče v lobby vyhodit (**Kick**); z jeho adresy se do té hry už nedá vrátit.
- Lobby, ve které se 15 minut nic neděje, se zavře. Kdo se nenačte do 90 s, zruší start; kdo 60 s nestíhá, počítá se jako poražený.
- Ve veřejné hře má každý 3 pauzy, každá nejdéle 2 minuty.
- Neznámým lidem nejde zabránit v podvádění typu odkrytá mapa: každý prohlížeč má celý stav hry.

## Co čekat

- Marker a hlas přijdou hned. Jednotky se pohnou po odezvě sítě plus až 0,1 s (server ve Frankfurtu při odezvě 23 ms: obvykle 0,1 s).
- Pauzu dá kdokoli (Esc → **Pause for everyone**), pokračovat může kdokoli.
- Krátký výpadek sítě se zahojí sám. Po obnovení nebo zavření karty otevři hru ve stejném prohlížeči a klikni **Rejoin match**. Hra se dopočítá od začátku (u půlhodinového zápasu asi půl minuty), ostatní mezitím čekají. Kdo se do 2 minut nevrátí, počítá se jako poražený a ostatní hrají dál.
- Po zápase klikněte na **Rematch**. Až hlasují všichni (nejdéle 60 s), stránka se obnoví do stejné lobby se stejným nastavením a hostitel dá **Start match**. Kdo nehlasuje, o místo přijde.
- Vzdát se jde přes **Esc → Surrender**. Kdo zápas opustí, prohrává. Po rozhodnutí zápasu se ukáže tabulka všech hráčů.
- Když se obě hry rozejdou (desync), zápas skončí; oba si stáhněte report (**Download report**).
- Hláška o jiné verzi: oba klikněte **Update the game** a hostitel založí hru znovu.
- Push do `packages/` nebo `apps/server/` znovu nasadí server a ukončí běžící zápasy. Během hraní nepushovat.

## Lokální test (dvě okna)

1. V kořeni projektu spusť `npx pnpm@10 dev`. Nastartuje klienta (<http://localhost:5173>) i server (`ws://localhost:2567`); v terminálu musí být `Realms of Eternia relay listening on port 2567`. Zastaví se přes Ctrl+C.
2. První okno: <http://localhost:5173> → **Multiplayer → Host a game → Copy invite link**.
3. Druhé okno (samostatné okno vedle prvního, klidně jiný prohlížeč): vlož odkaz → **Join** → **Ready**.
4. První okno: **Start match**.

Samostatně jdou spustit `npx pnpm@10 dev:client` a `npx pnpm@10 dev:server`. Hláška **Server not reachable at ws://localhost:2567** znamená, že server neběží: podívej se do terminálu na jeho chybu (třeba obsazený port 2567 starým serverem).

| Kde    | Proměnná                | Hodnota                                            |
| ------ | ----------------------- | -------------------------------------------------- |
| Klient | `VITE_SERVER_URL`       | `wss://…`; v produkci bez ní se multiplayer skryje |
| Server | `PORT`                  | nastaví hosting                                    |
| Server | `ALLOWED_ORIGINS`       | povolené weby oddělené čárkou; prázdné = kterýkoli |
| Server | `MAX_ROOMS`             | nejvýš her naráz (výchozí 50)                      |
| Server | `MAX_ROOMS_PER_ADDRESS` | nejvýš her z jedné adresy (výchozí 3)              |
