"""Copy of the living-planet game (`world` namespace)."""
E = []


def put(prefix, rows):
    for key, it, en in rows:
        E.append((f"world.{prefix}.{key}" if prefix else f"world.{key}", it, en))


put("title", [
    ("tagline", "Riaccendi il mondo", "Rekindle the world"),
    ("lead", "Una notte tutte le luci del pianeta si spensero. Ne è rimasta una, ed è la tua.", "One night every light on the planet went out. One is left, and it is yours."),
    ("menu", "Menu principale", "Main menu"),
    ("continue", "Continua", "Continue"),
    ("continueHint", "{name} · anno {year}", "{name} · year {year}"),
    ("story", "Storia", "Story"),
    ("storyHint", "Sette capitoli, dalla prima lampada all’alba", "Seven chapters, from the first lamp to dawn"),
    ("free", "Mondo libero", "Open world"),
    ("freeHint", "Il tuo pianeta, i tuoi rivali, nessuna fine", "Your planet, your rivals, no end"),
    ("creative", "Creativa", "Creative"),
    ("creativeHint", "Tutto sbloccato: costruisci e basta", "Everything unlocked: just build"),
    ("atlas", "Atlante", "Atlas"),
    ("atlasHint", "Nazioni rivali su un pianeta sempre nuovo, o sulla Terra vera", "Rival nations on an ever-new planet, or on the real Earth"),
    ("about.story", "La tua gente conserva l’ultima lampada. Ritrova le stazioni dell’Anello, scopri che cosa accadde quella notte e decidi come finisce.", "Your people keep the last lamp. Find the stations of the Ring, learn what happened that night and decide how it ends."),
    ("about.free", "Dai un nome a un pianeta e fallo crescere a modo tuo. Fino a tre nazioni lo abitano con te: alleate, clienti o nemiche.", "Name a planet and let it grow your way. Up to three nations share it with you: as allies, customers or enemies."),
    ("about.creative", "Tutte le scoperte sono già fatte. Disegna città, ferrovie e coste senza fretta.", "Every discovery is already made. Draw cities, railways and coasts at your own pace."),
    ("about.atlas", "Prendi il governo di una nazione di oggi: economia, alleanze, spie e guerre, fino alla Luna e a Marte.", "Take over a nation of today: economy, alliances, spies and wars, as far as the Moon and Mars."),
    ("lit", "Stazioni ritrovate: {n} su 7", "Stations found: {n} of 7"),
    ("worlds", "I tuoi mondi", "Your worlds"),
    ("trophies", "Trofei", "Trophies"),
    ("guide", "Come si gioca", "How to play"),
    ("settings", "Impostazioni", "Settings"),
    ("noWorlds", "Nessun mondo salvato", "No saved worlds"),
    ("noWorldsBody", "Comincia una storia o un mondo libero: si salva da solo.", "Start a story or an open world: it saves by itself."),
    ("delete", "Elimina {name}", "Delete {name}"),
    ("confirmDelete", "Eliminare per sempre?", "Delete for good?"),
    ("yesDelete", "Elimina", "Delete"),
    ("keep", "Tieni", "Keep"),
    ("lightShare", "{n, number}% di luce", "{n, number}% light"),
    ("close", "Chiudi", "Close"),
    ("newPlanet", "Il pianeta", "The planet"),
    ("seed", "Nome del pianeta", "Planet name"),
    ("seedHint", "Ogni nome genera un mondo diverso, sempre lo stesso.", "Each name makes a different world, always the same one."),
    ("shuffle", "Un altro pianeta", "Another planet"),
    ("challenge", "Sfida", "Challenge"),
    ("challenge0", "Mite", "Gentle"),
    ("challenge1", "Giusta", "Fair"),
    ("challenge2", "Dura", "Harsh"),
    ("challengeHint0", "Risorse generose, catastrofi rare.", "Generous resources, rare disasters."),
    ("challengeHint1", "Come il mondo è stato pensato.", "The world as intended."),
    ("challengeHint2", "Poco margine, rivali in fretta.", "Little slack, rivals in a hurry."),
    ("rivals", "Altre nazioni", "Other nations"),
    ("begin", "Comincia", "Begin"),
    ("loading", "Il pianeta prende forma", "The planet takes shape"),
    ("loadFailed", "Non riesco ad aprire questo mondo.", "This world could not be opened."),
    ("backHome", "Torna al menu", "Back to menu"),
    ("graphicsLost", "La grafica si è interrotta. Il mondo è salvo: ricarica la pagina.", "Graphics stopped. Your world is safe: reload the page."),
])
put("mode", [("story", "Storia", "Story"), ("free", "Mondo libero", "Open world"), ("creative", "Creativa", "Creative")])
put("nation", [
    ("aurion", "Aurion", "Aurion"), ("velmara", "Velmara", "Velmara"), ("saharel", "Saharel", "Saharel"), ("borea", "Borea", "Borea"),
    ("velmaraWho", "Gente di mare. Commerciano con tutti e non dimenticano un prezzo.", "Sea people. They trade with everyone and never forget a price."),
    ("saharelWho", "Clan del sole. Fieri, veloci, pronti a prendersi quel che non viene dato.", "Clans of the sun. Proud, quick, ready to take what is not given."),
    ("boreaWho", "Città di legno e neve. Costruiscono piano e per sempre.", "Cities of timber and snow. They build slowly, and for good."),
])
put("hud", [
    ("resources", "Risorse", "Resources"), ("coins", "Auri", "Auri"), ("food", "Cibo", "Food"), ("ore", "Minerale", "Ore"), ("materials", "Materiali", "Materials"), ("goods", "Merci", "Goods"),
    ("power", "Energia", "Power"), ("water", "Acqua", "Water"), ("knowledge", "Sapere", "Knowledge"), ("people", "Abitanti", "People"), ("light", "Luce", "Light"), ("morale", "Umore", "Morale"),
    ("stock", "In magazzino", "In store"),
    ("weekly", "Ogni settimana", "Each week"),
    ("made", "Prodotta", "Produced"),
    ("needed", "Richiesta", "Needed"),
    ("housed", "Abitanti e case", "People and homes"),
    ("perWeek", "{n} a settimana", "{n} a week"), ("usedOf", "{used} su {total} usati", "{used} of {total} used"), ("storeOf", "{now} su {limit} in magazzino", "{now} of {limit} stored"),
    ("thousand", "{n, number} mila", "{n, number}k"),
    ("year", "Anno {n}", "Year {n}"), ("week", "Settimana {n}", "Week {n}"),
    ("spring", "Primavera", "Spring"), ("summer", "Estate", "Summer"), ("autumn", "Autunno", "Autumn"), ("winter", "Inverno", "Winter"),
    ("pause", "Pausa", "Pause"), ("play", "Riprendi", "Resume"), ("speed", "Velocità {n}", "Speed {n}"), ("paused", "In pausa", "Paused"),
    ("menu", "Menu di gioco", "Game menu"), ("resume", "Torna al gioco", "Back to game"), ("save", "Salva ora", "Save now"), ("saved", "Salvato", "Saved"), ("quit", "Esci al menu", "Quit to menu"),
    ("soundOn", "Attiva l’audio", "Turn sound on"), ("soundOff", "Disattiva l’audio", "Turn sound off"),
    ("detail", "Dettaglio grafico", "Graphics detail"), ("detailLow", "Leggero", "Light"), ("detailMedium", "Medio", "Medium"), ("detailHigh", "Alto", "High"),
    ("home", "Vai alla capitale", "Go to the capital"), ("orbit", "Guarda dall’orbita", "View from orbit"),
    ("lens", "Lenti", "Lenses"), ("pages", "Governo", "Government"), ("close", "Chiudi", "Close"), ("back", "Indietro", "Back"),
    ("advisor", "Serve attenzione", "Needs attention"), ("goals", "Obiettivi", "Goals"), ("chapter", "Capitolo {n}", "Chapter {n}"), ("hideGoals", "Nascondi obiettivi", "Hide goals"), ("showGoals", "Mostra obiettivi", "Show goals"),
    ("map", "Pianeta", "Planet"),
    ("mapHelp", "Pianeta interattivo. Trascina per girarlo, rotella per avvicinarti, frecce per muoverti, Invio per scegliere il punto al centro.", "Interactive planet. Drag to turn it, wheel to come closer, arrows to move, Enter to choose the point in the centre."),
    ("log", "Cronaca", "Chronicle"), ("logEmpty", "Ancora nulla da raccontare.", "Nothing to tell yet."),
    ("hintMove", "Trascina per girare il pianeta · rotella per avvicinarti", "Drag to turn the planet · wheel to come closer"),
    ("hintBuild", "Tocca un terreno per vedere che cosa può diventare", "Touch a piece of land to see what it can become"),
])
put("lens", [("none", "Natura", "Nature"), ("light", "Luce", "Light"), ("water", "Fertilità", "Fertility"), ("riches", "Giacimenti", "Deposits"), ("wind", "Vento e sole", "Wind and sun"), ("ways", "Rete", "Network"), ("powers", "Potenze", "Powers")])
put("biome", [
    ("ocean", "Oceano", "Ocean"), ("shelf", "Bassi fondali", "Shallows"), ("ice", "Ghiacci", "Ice"), ("tundra", "Tundra", "Tundra"), ("taiga", "Taiga", "Taiga"), ("forest", "Foresta", "Forest"),
    ("meadow", "Praterie", "Meadows"), ("steppe", "Steppa", "Steppe"), ("savanna", "Savana", "Savanna"), ("desert", "Deserto", "Desert"), ("jungle", "Giungla", "Jungle"), ("peak", "Vette", "Peaks"), ("ash", "Terra bruciata", "Ashen land"), ("healed", "Terra guarita", "Healed land"),
])
put("land", [
    ("fertile", "Fertilità", "Fertility"), ("water", "Acqua", "Water"), ("ore", "Giacimenti", "Deposits"), ("wind", "Vento", "Wind"), ("sun", "Sole", "Sun"), ("risk", "Rischio", "Risk"),
    ("found", "Fonda un distretto", "Found a district"), ("best", "Adatto", "Suited"), ("arrive", "{n} settimane", "{n} weeks"), ("byRoad", "Via terra", "Overland"), ("bySea", "Via mare", "By sea"),
    ("confirm", "Fonda qui", "Found it here"), ("choose", "Scegli una vocazione", "Choose a vocation"), ("other", "Poco adatti", "Poorly suited"), ("site", "Resa del luogo", "Site yield"),
    ("foreign", "Territorio di {name}", "Land of {name}"), ("wild", "Terra di nessuno", "No one’s land"), ("ours", "Territorio di Aurion", "Land of Aurion"),
    ("sea", "Mare aperto: qui passano le rotte.", "Open sea: this is where the lanes run."),
])
put("kind", [
    ("city", "Città", "City"), ("farm", "Campi", "Farmland"), ("spring", "Acquedotto", "Waterworks"), ("mine", "Miniera", "Mine"), ("forge", "Fonderia", "Foundry"), ("works", "Officine", "Workshops"),
    ("wind", "Parco eolico", "Wind farm"), ("solar", "Campo solare", "Solar field"), ("reactor", "Reattore", "Reactor"), ("campus", "Ateneo", "University"), ("clinic", "Ospedale", "Hospital"), ("grove", "Riserva", "Sanctuary"),
    ("harbor", "Porto", "Harbour"), ("spaceport", "Cosmodromo", "Spaceport"), ("bastion", "Bastione", "Bastion"),
])
put("kindWhat", [
    ("city", "Case, botteghe e tasse. Tutto il resto vive grazie a chi abita qui.", "Homes, shops and taxes. All else lives off those who live here."),
    ("farm", "Cibo per le città. Rende d’estate, dorme d’inverno.", "Food for the cities. Yields in summer, sleeps in winter."),
    ("spring", "Acqua pulita per case, campi e fabbriche.", "Clean water for homes, fields and factories."),
    ("mine", "Estrae il minerale. Rovina la terra intorno.", "Digs the ore. Spoils the land around it."),
    ("forge", "Fonde il minerale in materiali da costruzione.", "Smelts ore into building materials."),
    ("works", "Trasforma i materiali in merci per le botteghe e per i razzi.", "Turns materials into goods for shops and rockets."),
    ("wind", "Energia pulita. Forte sui crinali e sulle coste.", "Clean power. Strong on ridges and coasts."),
    ("solar", "Energia dal sole. Meglio dove piove poco.", "Power from the sun. Best where rain is rare."),
    ("reactor", "Energia per un’intera regione. Vuole molta acqua.", "Power for a whole region. Needs plenty of water."),
    ("campus", "Produce sapere, la valuta delle scoperte.", "Makes knowledge, the coin of discovery."),
    ("clinic", "Cura chi vive vicino: più salute, più nascite.", "Cares for those nearby: more health, more births."),
    ("grove", "Fa ricrescere la natura e guarisce la terra bruciata.", "Lets nature return and heals ashen land."),
    ("harbor", "Commercio, magazzini e rotte verso altri continenti.", "Trade, stores and lanes to other continents."),
    ("spaceport", "La strada verso l’orbita.", "The road to orbit."),
    ("bastion", "Protegge da incursioni e disastri, allarga i confini, ospita gli informatori.", "Guards against raids and disasters, widens borders, houses informants."),
])
put("district", [
    ("level", "Livello {n}", "Level {n}"), ("residents", "Residenti", "Residents"), ("morale", "Umore", "Morale"), ("power", "Energia", "Power"), ("water", "Acqua", "Water"), ("supply", "Collegamenti", "Links"), ("staff", "Personale", "Staff"), ("condition", "Stato", "Condition"), ("growth", "Crescita", "Growth"),
    ("output", "Produce", "Makes"), ("building", "In costruzione", "Under construction"), ("travelling", "Coloni in viaggio", "Settlers on the way"), ("upgrading", "Ampliamento in corso", "Being enlarged"), ("weeksLeft", "ancora {n} settimane", "{n} weeks left"),
    ("enlarge", "Amplia a livello {n}", "Enlarge to level {n}"), ("connect", "Collega", "Connect"), ("dismantle", "Smantella", "Dismantle"), ("dismantleSure", "Smantellare {name}?", "Dismantle {name}?"), ("sure", "Smantella", "Dismantle"), ("cancel", "Annulla", "Cancel"),
    ("capital", "Capitale", "Capital"), ("of", "di {name}", "of {name}"), ("restless", "Vogliono andarsene", "They want to leave"),
    ("connectHow", "Scegli il distretto da raggiungere", "Choose the district to reach"), ("road", "Strada", "Road"), ("rail", "Ferrovia", "Railway"), ("sea", "Rotta marittima", "Sea lane"), ("lay", "Costruisci", "Build"),
    ("units.power", "energia", "power"), ("units.food", "cibo", "food"), ("units.water", "acqua", "water"), ("units.ore", "minerale", "ore"), ("units.materials", "materiali", "materials"), ("units.goods", "merci", "goods"), ("units.knowledge", "sapere", "knowledge"), ("units.care", "cure", "care"), ("units.trade", "auri", "auri"), ("units.homes", "abitanti", "people"),
])
put("ruin", [
    ("name", "Stazione dell’Anello", "Ring station"), ("found", "Un arco spezzato, ancora tiepido. Qualcosa, sotto, non ha mai smesso di ronzare.", "A broken arch, still warm. Something beneath has never stopped humming."),
    ("dig", "Comincia lo scavo", "Start digging"), ("digging", "Scavo in corso", "Digging under way"), ("open", "Aperta. La sua voce è nella Cronaca.", "Open. Its voice is in the Chronicle."), ("read", "Rileggi", "Read again"), ("fragment", "Voce {n} di 7", "Voice {n} of 7"),
])
put("fragment", [
    ("1", "«Turno di notte, stazione Uno. L’Anello rende il doppio del previsto. Qui sotto brindano tutti. Io guardo il termometro del mare e non brindo.» — Ysolde Arran, ingegnera", "“Night shift, station One. The Ring yields twice what we planned. Down here they are all drinking to it. I watch the sea’s thermometer, and I don’t.” — Ysolde Arran, engineer"),
    ("2", "«Lo hanno chiamato clima strano. Tre raccolti persi non sono strani. Gli specchi mandano giù più sole di quanto il mondo sappia bere.»", "“They called it odd weather. Three lost harvests are not odd. The mirrors send down more sun than the world can drink.”"),
    ("3", "«Ho chiesto di ridurre di un decimo. Mi hanno risposto che un decimo di luce in meno è un decimo di voti in meno.»", "“I asked for one tenth less. They told me one tenth less light is one tenth fewer votes.”"),
    ("4", "«Siamo in sette, una per stazione. Non ci siamo mai viste. Ci scriviamo di notte, quando la rete è quieta. Abbiamo tutte figli.»", "“There are seven of us, one to a station. We have never met. We write at night, when the grid is quiet. We all have children.”"),
    ("5", "«La terra intorno alle stazioni è nera. Se l’Anello resta acceso fino a primavera, sarà nera dappertutto. L’ho calcolato quattro volte.»", "“The land round the stations is black. If the Ring stays lit until spring it will be black everywhere. I worked it out four times.”"),
    ("6", "«Domani, a mezzanotte, sette mani sullo stesso interruttore. Ci malediranno. Bene: vorrà dire che saranno vivi per farlo.»", "“Tomorrow, at midnight, seven hands on the same switch. They will curse us. Good: it will mean they are alive to do it.”"),
    ("7", "«A chi riaccende: non fu un guasto. Fummo noi. L’Anello si può rifare, piccolo, giusto, di tutti. Non fatelo da soli. — Ysolde, e le altre sei»", "“To whoever lights it again: it was no failure. It was us. The Ring can be made anew, small, fair, everyone’s. Do not do it alone. — Ysolde, and the other six”"),
])
put("chapter", [
    ("lamp.name", "Una sola lampada", "A single lamp"),
    ("lamp.text", "Centododici anni fa, in una notte, si spense tutto. Le città si svuotarono, le strade si coprirono d’erba. Ad Auronia una lampada è rimasta accesa: qualcuno, ogni sera, l’ha rifornita. Stasera tocca a te.", "A hundred and twelve years ago, in one night, everything went dark. Cities emptied, grass covered the roads. In Auronia one lamp stayed lit: someone, every evening, filled it. Tonight it is your turn."),
    ("hands.name", "Mani nella terra", "Hands in the earth"),
    ("hands.text", "La lampada non basta più: la vedono da lontano, e arrivano. Servono metallo, tetti, una seconda città. Il mondo di prima è sepolto a pochi metri; quello nuovo va scavato.", "The lamp is no longer enough: they see it from afar, and they come. You need metal, roofs, a second city. The old world lies a few metres down; the new one must be dug."),
    ("faces.name", "Altre luci", "Other lights"),
    ("faces.text", "Gli esploratori sono tornati con una notizia che nessuno osava sperare: dietro l’orizzonte ci sono altre finestre accese. Non sappiamo se siano amici. Sappiamo che non siamo soli.", "The scouts came back with news no one dared hope for: beyond the horizon there are other lit windows. We do not know whether they are friends. We know we are not alone."),
    ("under.name", "Ciò che dorme sotto", "What sleeps beneath"),
    ("under.text", "Le terre bruciate non sono un caso: al centro di ciascuna c’è una stazione dell’Anello, la macchina che dava luce al mondo. Se vogliamo capire perché si spense, dobbiamo scendere. E guarire quello che ha lasciato.", "The ashen lands are no accident: at the heart of each stands a station of the Ring, the machine that gave the world its light. To learn why it went out, we must go down. And heal what it left behind."),
    ("weight.name", "Il peso della luce", "The weight of light"),
    ("weight.text", "La gente comincia a dare per scontata la sera illuminata. È una vittoria, e un rischio. Treni, energia, consenso: un paese grande si regge su cose che nessuno nota finché funzionano.", "People are starting to take lit evenings for granted. It is a victory, and a risk. Trains, power, consent: a great country rests on things no one notices while they work."),
    ("above.name", "Sopra le nuvole", "Above the clouds"),
    ("above.text", "Le voci delle ingegnere parlano dell’Anello come di una cosa ancora lassù, a pezzi, che gira in silenzio. Per saperne di più bisogna andare a vedere.", "The engineers’ voices speak of the Ring as something still up there, in pieces, turning in silence. To know more we have to go and look."),
    ("dawn.name", "L’alba", "Dawn"),
    ("dawn.text", "Specchi in orbita, una stazione, un paese intero che guarda in alto. Possiamo riaccendere quello che sette donne spensero per salvarci. Questa volta sapendo quanto pesa.", "Mirrors in orbit, a station, a whole country looking up. We can relight what seven women put out to save us. This time knowing what it weighs."),
    ("begin", "Accendi la lampada", "Light the lamp"), ("next", "Avanti", "Go on"), ("reward", "In dote: {coins} auri, {materials} materiali", "Granted: {coins} auri, {materials} materials"),
])
put("goal", [
    ("power", "Costruisci impianti di energia", "Build power plants"), ("table", "Apri dei campi", "Open farmland"), ("study", "Avvia una scoperta", "Begin a discovery"), ("mine", "Apri una miniera", "Open a mine"), ("forge", "Accendi una fonderia", "Light a foundry"),
    ("cities", "Fonda una seconda città", "Found a second city"), ("pop", "Abitanti (migliaia)", "People (thousands)"), ("pact", "Firma un patto", "Sign a pact"), ("goods", "Costruisci officine", "Build workshops"), ("tech", "Completa scoperte", "Complete discoveries"), ("law", "Fai approvare una legge", "Pass a law"),
    ("ruin", "Scava stazioni dell’Anello", "Dig out Ring stations"), ("grove", "Fonda riserve", "Found sanctuaries"), ("heal", "Guarisci terre bruciate", "Heal ashen land"), ("rail", "Posa ferrovie", "Lay railways"), ("light", "Porta la luce al", "Bring light to"), ("morale", "Porta l’umore al", "Bring morale to"),
    ("rockets", "Scopri i razzi", "Discover rockets"), ("spaceport", "Costruisci il cosmodromo", "Build the spaceport"), ("orbit", "Completa tappe in orbita", "Complete steps in orbit"),
])
put("ending", [
    ("title", "La domanda", "The question"),
    ("body", "Tutto è pronto. L’Anello può riaccendersi. Le sette scrissero: non fatelo da soli. In sala, qualcuno ricorda che da soli saremmo i padroni del mattino. L’interruttore è sotto la tua mano.", "All is ready. The Ring can be lit again. The seven wrote: do not do it alone. In the room, someone notes that alone we would own the morning. The switch is under your hand."),
    ("a", "La luce è di tutti", "The light is everyone’s"), ("b", "La luce è nostra", "The light is ours"),
    ("shareTitle", "Mattino comune", "A shared morning"), ("shareBody", "Quella notte, dallo spazio, si videro accendersi quattro continenti insieme. Nessuno seppe dire chi avesse cominciato. Il tuo mondo continua.", "That night, from space, four continents were seen to light up together. No one could say who had started it. Your world goes on."),
    ("keepTitle", "Il mattino di uno solo", "One nation’s morning"), ("keepBody", "La vostra notte finì prima di quella degli altri. Dalle finestre buie oltre il mare, in molti guardarono verso di voi. Il tuo mondo continua.", "Your night ended before theirs. From dark windows across the sea, many looked your way. Your world goes on."),
    ("go", "Continua a giocare", "Keep playing"),
])
D = [
    ("wanderers", "Una carovana al cancello", "A caravan at the gate", "Duecento persone hanno seguito la luce per settimane. Portano poco, e hanno fame.", "Two hundred people have followed the light for weeks. They carry little, and they are hungry.", "Apri le porte", "Open the gates", "Più abitanti, meno cibo", "More people, less food", "Non ora", "Not now", "La gente mormora", "People murmur"),
    ("lampnight", "La notte delle lanterne", "Lantern night", "I quartieri chiedono una festa: una sera all’anno, ogni finestra accesa.", "The districts ask for a festival: one evening a year, every window lit.", "Che si faccia", "Let there be one", "−50 auri, umore alto", "−50 auri, high morale", "Meglio risparmiare", "Better to save", "+18 materiali", "+18 materials"),
    ("deepvein", "La vena profonda", "The deep vein", "Sotto la miniera c’è un filone enorme. Il capomastro dice che le volte non sono pronte.", "Below the mine runs a huge seam. The foreman says the vaults are not ready.", "Scavate", "Dig", "+120 minerale, miniere danneggiate", "+120 ore, mines damaged", "Prima la sicurezza", "Safety first", "Umore in salita", "Morale rises"),
    ("walkout", "Braccia conserte", "Folded arms", "Fonderie e miniere sono ferme. Chiedono turni più corti e un medico.", "Foundries and mines stand still. They ask for shorter shifts and a doctor.", "Hanno ragione", "They are right", "−80 auri, umore alto", "−80 auri, high morale", "Si torna al lavoro", "Back to work", "Impianti in ordine, rancore", "Plants in order, resentment"),
    ("oldmap", "Una mappa di prima", "A map from before", "Un antiquario vende una carta dell’Anello con un cerchio rosso che non conosciamo.", "A dealer sells a chart of the Ring with a red circle we do not know.", "Comprala", "Buy it", "−60 auri, una stazione rivelata", "−60 auri, a station revealed", "Vendi le tue copie", "Sell your own copies", "+40 auri", "+40 auri"),
    ("coldspell", "Settimane dure", "Hard weeks", "Il tempo non dà tregua. Nelle case più povere mancano porte e stufe.", "The weather gives no rest. The poorest homes lack doors and stoves.", "Distribuisci materiali", "Hand out materials", "−25 materiali, umore alto", "−25 materials, high morale", "Passerà", "It will pass", "Alcuni se ne vanno", "Some will leave"),
    ("inventor", "L’officina in soffitta", "The attic workshop", "Una ragazza di sedici anni ha rifatto da sola un relè dell’Anello. Vorrebbe un laboratorio.", "A girl of sixteen has rebuilt a Ring relay on her own. She would like a laboratory.", "Daglielo", "Give it to her", "−90 auri, +80 sapere", "−90 auri, +80 knowledge", "Un encomio basta", "A commendation will do", "Umore in salita", "Morale rises"),
    ("envoy", "Un’inviata di {nation}", "An envoy from {nation}", "Il loro raccolto è andato male. Chiede grano, e non le piace doverlo chiedere.", "Their harvest failed. She asks for grain, and dislikes having to ask.", "Manda il grano", "Send the grain", "−200 cibo, amicizia", "−200 food, friendship", "Vendilo a caro prezzo", "Sell it dear", "+30 auri, freddezza", "+30 auri, coldness"),
    ("ashchildren", "Erba nella cenere", "Grass in the ash", "I bambini vanno a giocare sulla terra guarita. I medici non sanno se sia sicuro.", "Children go to play on the healed land. The doctors do not know whether it is safe.", "Controlli e parchi", "Checks and parks", "−60 auri, umore alto", "−60 auri, high morale", "Chiudi e studia", "Close it and study", "+50 sapere, malumore", "+50 knowledge, discontent"),
    ("signal", "Un segnale dall’alto", "A signal from above", "I satelliti captano un battito regolare: un pezzo dell’Anello è ancora sveglio.", "The satellites pick up a steady pulse: a piece of the Ring is still awake.", "Dillo a tutti", "Tell everyone", "+160 sapere, stima delle nazioni", "+160 knowledge, regard of nations", "Tienilo segreto", "Keep it secret", "+260 sapere, sospetti", "+260 knowledge, suspicion"),
]
for i, ti, te, bi, be, ai, ae, ahi, ahe, ci, ce, chi, che in D:
    put(f"dilemma.{i}", [("title", ti, te), ("body", bi, be), ("a", ai, ae), ("aHint", ahi, ahe), ("b", ci, ce), ("bHint", chi, che)])
put("hazard", [("storm", "Tempesta", "Storm"), ("quake", "Terremoto", "Earthquake"), ("eruption", "Eruzione", "Eruption"), ("drought", "Siccità", "Drought"), ("plague", "Epidemia", "Epidemic"), ("fire", "Incendio", "Fire")])
put("trouble", [
    ("debt", "Casse vuote", "Empty coffers"), ("hunger", "Il cibo finisce", "Food is running out"), ("dark", "Energia insufficiente", "Not enough power"), ("thirst", "Manca l’acqua", "Water is short"), ("hands", "Mancano lavoratori", "Workers are short"), ("crowded", "Case piene", "Homes are full"), ("sick", "Poche cure", "Too little care"),
    ("choked", "Strada intasata", "Choked road"), ("restless", "Un distretto vuole andarsene", "A district wants to leave"), ("idle", "Nessuna scoperta in corso", "No discovery under way"), ("losses", "Spendi più di quanto incassi", "You spend more than you earn"), ("noore", "Fonderie senza minerale", "Foundries without ore"),
])
put("error", [
    ("coins", "Mancano auri", "Not enough auri"), ("materials", "Mancano materiali", "Not enough materials"), ("goods", "Mancano merci", "Not enough goods"), ("food", "Manca cibo", "Not enough food"), ("ore", "Manca minerale", "Not enough ore"), ("sea", "È mare", "This is sea"), ("taken", "Già occupato", "Already taken"), ("ruin", "C’è una stazione antica", "An old station stands here"), ("peak", "Troppo ripido", "Too steep"), ("ice", "Ghiaccio perenne", "Permanent ice"), ("ash", "Terra bruciata: prima va guarita", "Ashen land: heal it first"),
    ("tech", "Serve una scoperta", "Needs a discovery"), ("coast", "Serve la costa", "Needs a coast"), ("foreign", "Territorio altrui", "Foreign land"), ("far", "Troppo lontano dai tuoi distretti", "Too far from your districts"), ("route", "Nessuna via per arrivarci", "No way to get there"), ("missing", "Non più disponibile", "No longer available"), ("building", "Lavori in corso", "Works under way"), ("top", "Già al massimo", "Already at its best"), ("young", "Deve prima crescere", "Must grow first"),
    ("capital", "La capitale non si smantella", "The capital cannot be dismantled"), ("ends", "Servono due tuoi distretti finiti", "Needs two finished districts of yours"), ("needs", "Mancano le scoperte precedenti", "Earlier discoveries are missing"), ("wait", "Il Consiglio ne riparlerà più avanti", "The Council will revisit it later"), ("slots", "Non c’è posto per altre leggi", "No room for more laws"), ("enough", "Hai già il loro favore", "You already have their favour"), ("opinion", "Non si fidano abbastanza", "They do not trust you enough"), ("bastion", "Serve un bastione", "Needs a bastion"), ("spaceport", "Serve il cosmodromo", "Needs the spaceport"), ("full", "Magazzini pieni", "Stores are full"),
])
put("event", [
    ("founded", "Coloni in marcia: {place}", "Settlers set out: {place}"), ("built", "{place} è pronta", "{place} is ready"), ("enlarged", "{place} si è ingrandita", "{place} has grown"), ("linked", "Nuovo collegamento per {place}", "New link to {place}"), ("discovery", "Scoperta: {what}", "Discovery: {what}"), ("law", "Il Consiglio approva: {what}", "The Council passes: {what}"), ("lawFailed", "Il Consiglio respinge: {what}", "The Council rejects: {what}"),
    ("hazard", "{what} a {place}", "{what} at {place}"), ("ruin", "Una voce dalla stazione", "A voice from the station"), ("chapter", "Capitolo concluso: {what}", "Chapter closed: {what}"), ("left", "{place} passa a {nation}", "{place} goes over to {nation}"), ("joined", "{place} si unisce a noi", "{place} joins us"), ("pact", "{nation}: {what}", "{nation}: {what}"),
    ("raidHit", "{nation} saccheggia {place}", "{nation} raids {place}"), ("raidHeld", "{place} respinge {nation}", "{place} drives off {nation}"), ("orbit", "In orbita: {what}", "In orbit: {what}"), ("healed", "La terra è guarita a {place}", "The land has healed at {place}"), ("spyOk", "Missione riuscita: {nation}", "Mission done: {nation}"), ("spyNo", "Informatori scoperti: {nation}", "Informants caught: {nation}"), ("wilds", "terre selvagge", "the wilds"),
])
put("page", [("science", "Scienza", "Science"), ("council", "Consiglio", "Council"), ("powers", "Potenze", "Powers"), ("treasury", "Tesoreria", "Treasury"), ("sky", "Orbita", "Orbit"), ("log", "Cronaca", "Chronicle")])
put("science", [
    ("lead", "Ogni stella è una scoperta. Il sapere arriva da città e atenei.", "Each star is a discovery. Knowledge comes from cities and universities."), ("rate", "{n, number} sapere a settimana", "{n, number} knowledge a week"), ("study", "Studia", "Study"), ("studying", "In studio", "Being studied"), ("known", "Conosciuta", "Known"), ("cost", "{n} sapere", "{n} knowledge"), ("eta", "circa {n} settimane", "about {n} weeks"), ("needs", "Prima: {list}", "First: {list}"), ("pick", "Tocca una stella", "Touch a star"),
    ("branch.life", "La Spiga", "The Ear"), ("branch.matter", "L’Incudine", "The Anvil"), ("branch.energy", "La Fiamma", "The Flame"), ("branch.bonds", "Il Ponte", "The Bridge"), ("branch.people", "Il Cerchio", "The Circle"), ("branch.sky", "La Freccia", "The Arrow"),
])
T = [
    ("irrigation", "Irrigazione", "Irrigation", "Campi +25%", "Farmland +25%"), ("medicine", "Medicina", "Medicine", "Ospedali +40%", "Hospitals +40%"), ("greenhouses", "Serre", "Greenhouses", "L’inverno pesa meno sui campi", "Winter weighs less on farms"), ("ashseed", "Semi di cenere", "Ash seeds", "Le riserve guariscono la terra più in fretta", "Sanctuaries heal the land faster"), ("genome", "Genoma", "Genome", "Più nascite ovunque", "More births everywhere"),
    ("tempering", "Tempra", "Tempering", "Fonderie +25%", "Foundries +25%"), ("prefab", "Prefabbricati", "Prefabrication", "Cantieri più rapidi del 30%", "Building 30% faster"), ("alloys", "Leghe", "Alloys", "Costruire costa il 20% di materiali in meno", "Building takes 20% fewer materials"), ("automation", "Automazione", "Automation", "Ogni distretto vuole il 20% di lavoratori in meno", "Each district needs 20% fewer workers"), ("nanoforge", "Nanofucina", "Nanoforge", "Officine +50%", "Workshops +50%"),
    ("longblades", "Pale lunghe", "Long blades", "Eolico +30%", "Wind +30%"), ("storage", "Accumulo", "Storage", "Solare +35%", "Solar +35%"), ("fission", "Fissione", "Fission", "Sblocca i reattori", "Unlocks reactors"), ("superconductors", "Superconduttori", "Superconductors", "Tutta l’energia +15%", "All power +15%"), ("fusion", "Fusione", "Fusion", "I reattori rendono più del doppio", "Reactors yield more than double"),
    ("rails", "Ferrovie", "Railways", "Sblocca le ferrovie", "Unlocks railways"), ("searoutes", "Rotte oceaniche", "Ocean lanes", "Si fonda oltremare da ogni costa", "Found overseas from any coast"), ("drones", "Droni", "Drones", "I distretti isolati ricevono di più; scavi più lontani", "Isolated districts get more; dig further away"), ("maglev", "Levitazione", "Maglev", "I treni portano il doppio", "Trains carry double"), ("lightgrid", "Rete di luce", "Light grid", "Le nazioni amiche si illuminano a vicenda", "Friendly nations light each other"),
    ("schools", "Scuole", "Schools", "Atenei +30%", "Universities +30%"), ("rights", "Carta dei diritti", "Charter of rights", "Un posto in più per le leggi", "One more law slot"), ("envoys", "Ambasciate", "Embassies", "Doni e commercio rendono di più", "Gifts and trade yield more"), ("listeners", "Ascoltatori", "Listeners", "Missioni più sicure", "Safer missions"), ("union", "Unione", "Union", "Un altro posto per le leggi", "Another law slot"),
    ("rockets", "Razzi", "Rockets", "Sblocca il cosmodromo e i satelliti", "Unlocks the spaceport and satellites"), ("stations", "Stazioni", "Stations", "Sblocca la stazione orbitale", "Unlocks the orbital station"), ("mirrors", "Specchi", "Mirrors", "Sblocca gli specchi solari", "Unlocks the solar mirrors"), ("tether", "Ascensore", "Tether", "Sblocca l’ascensore spaziale", "Unlocks the space elevator"), ("ringworks", "Il nuovo Anello", "The new Ring", "Sblocca l’Anello", "Unlocks the Ring"),
]
for i, ni, ne, wi, we in T:
    put(f"tech.{i}", [("name", ni, ne), ("what", wi, we)])
put("council", [
    ("lead", "Quattro voci, pesate da quanti vivono e lavorano nei loro distretti. Oltre la metà, la legge passa.", "Four voices, weighed by how many live and work in their districts. Past one half, a law passes."), ("inForce", "In vigore", "In force"), ("slots", "{used} di {total} leggi", "{used} of {total} laws"), ("propose", "Metti ai voti", "Put to a vote"), ("repeal", "Abroga", "Repeal"), ("support", "Consenso previsto {n}%", "Expected support {n}%"), ("cost", "{n, number} auri a settimana", "{n, number} auri a week"), ("wait", "Se ne riparla tra {n} settimane", "Back in {n} weeks"), ("favour", "Cerca il favore", "Seek favour"), ("favourGot", "Favore +{n}%", "Favour +{n}%"), ("seats", "{n}% dei seggi", "{n}% of seats"), ("passed", "Approvata", "Passed"), ("rejected", "Respinta", "Rejected"),
    ("voice.hearth", "I Focolari", "The Hearths"), ("voice.roots", "Le Radici", "The Roots"), ("voice.wit", "L’Ingegno", "The Wits"), ("voice.iron", "Il Ferro", "The Iron"),
    ("who.hearth", "Città e ospedali: case, cure, pace.", "Cities and hospitals: homes, care, peace."), ("who.roots", "Campi, acque, riserve: la terra prima di tutto.", "Fields, waters, sanctuaries: the land first."), ("who.wit", "Atenei, energia, officine: avanti, sempre.", "Universities, power, workshops: ever onward."), ("who.iron", "Miniere, porti, bastioni: lavoro e ordine.", "Mines, harbours, bastions: work and order."),
])
L = [("openhomes", "Case aperte", "Open homes", "Le città ospitano il 15% di persone in più", "Cities house 15% more people"), ("freecare", "Cure per tutti", "Care for all", "Gli ospedali servono il 30% di persone in più", "Hospitals serve 30% more people"), ("nightshift", "Turni di notte", "Night shifts", "Le fabbriche rendono il 18% in più, l’umore scende", "Factories yield 18% more, morale falls"), ("greenbelt", "Cinture verdi", "Green belts", "L’inquinamento cala del 40%", "Pollution falls by 40%"), ("scholars", "Borse di studio", "Scholarships", "Atenei +25%", "Universities +25%"), ("lantern", "Notti illuminate", "Lit nights", "Umore più alto, le città usano più energia", "Higher morale, cities use more power"), ("granaries", "Granai comuni", "Common granaries", "Scorte di cibo +80%", "Food stores +80%"), ("freeports", "Porti franchi", "Free ports", "Porti +40%", "Harbours +40%"), ("watch", "La Guardia", "The Watch", "Disastri meno gravi, umore un po’ più basso", "Milder disasters, slightly lower morale")]
for i, ni, ne, wi, we in L:
    put(f"law.{i}", [("name", ni, ne), ("what", wi, we)])
put("powers", [
    ("lead", "Tre nazioni sullo stesso pianeta. Si allargano, commerciano, ricordano.", "Three nations on the same planet. They spread, they trade, they remember."), ("opinion", "Stima", "Regard"), ("people", "Abitanti", "People"), ("districts", "Distretti", "Districts"), ("light", "Luce", "Light"), ("tech", "Scoperte", "Discoveries"),
    ("gift", "Invia un dono", "Send a gift"), ("pact.none", "Nessun patto", "No pact"), ("pact.trade", "Patto commerciale", "Trade pact"), ("pact.alliance", "Alleanza", "Alliance"), ("pact.embargo", "Embargo", "Embargo"), ("breakPact", "Sciogli il patto", "End the pact"), ("needsOpinion", "da stima {n}", "from regard {n}"),
    ("missions", "Informatori", "Informants"), ("odds", "{n}% di riuscita", "{n}% chance"), ("noBastion", "Ti serve un bastione per avere informatori.", "You need a bastion to have informants."), ("mission.learn", "Copia una scoperta", "Copy a discovery"), ("mission.sabotage", "Sabota un impianto", "Sabotage a plant"), ("mission.whisper", "Semina malcontento", "Sow discontent"), ("fly", "Vedi la capitale", "See the capital"), ("ranking", "La luce del mondo", "The world’s light"),
])
put("treasury", [
    ("lead", "Quello che entra, quello che esce, quello che resta.", "What comes in, what goes out, what stays."), ("taxes", "Tasse", "Taxes"), ("trade", "Commercio", "Trade"), ("upkeep", "Manutenzione e leggi", "Upkeep and laws"), ("net", "Saldo settimanale", "Weekly balance"), ("rate", "Pressione fiscale", "Tax burden"), ("rateLow", "leggera", "light"), ("rateHigh", "pesante", "heavy"), ("rateHint", "Tasse alte riempiono le casse e abbassano l’umore.", "High taxes fill the coffers and lower morale."),
    ("market", "Mercato", "Market"), ("buy", "Compra {n}", "Buy {n}"), ("sell", "Vendi {n}", "Sell {n}"), ("trend", "Andamento", "Trend"), ("trendPop", "Abitanti (migliaia)", "People (thousands)"), ("trendLight", "Luce (%)", "Light (%)"), ("trendWait", "Il grafico comincia tra qualche settimana.", "The chart begins in a few weeks."),
])
put("sky", [
    ("lead", "Pezzo dopo pezzo, la luce torna in alto.", "Piece by piece, light returns above."), ("launch", "Lancia", "Launch"), ("launches", "{n} lanci su {total}", "{n} launches of {total}"), ("each", "Per lancio: {coins} auri, {materials} materiali, {goods} merci", "Per launch: {coins} auri, {materials} materials, {goods} goods"), ("done", "Completato", "Complete"), ("locked", "Prima la tappa precedente", "The previous step first"), ("allDone", "L’Anello è intero. Il mattino è di chi lo merita.", "The Ring is whole. Morning belongs to those who earn it."),
    ("satellites.name", "Satelliti", "Satellites"), ("satellites.what", "Rivelano ogni stazione antica e avvisano dei disastri.", "Reveal every old station and warn of disasters."), ("station.name", "Stazione orbitale", "Orbital station"), ("station.what", "Un avamposto abitato: più luce per la nazione.", "A crewed outpost: more light for the nation."), ("mirrors.name", "Specchi solari", "Solar mirrors"), ("mirrors.what", "+220 energia, giorno e notte.", "+220 power, day and night."), ("tether.name", "Ascensore spaziale", "Space elevator"), ("tether.what", "Il cavo che regge tutto il resto.", "The cable that holds up all the rest."), ("ring.name", "Il nuovo Anello", "The new Ring"), ("ring.what", "+900 energia. Una civiltà di Tipo I.", "+900 power. A Type I civilisation."),
])

ENTRIES = E

if __name__ == "__main__":
    from _merge import merge

    merge(ENTRIES, remove=("world",))
