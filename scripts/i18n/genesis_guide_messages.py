"""The living planet in the guide."""
from _merge import merge

ENTRIES = [
    ("guide.lead", "Prima il mondo vivente, poi l’Atlante, la partita geopolitica fra nazioni rivali.", "First the living world, then the Atlas, the geopolitical game of rival nations."),
    ("guide.nav.world", "Mondo vivente", "Living world"),
    ("guide.nav.goal", "Atlante", "Atlas"),
    ("guide.goal.title", "Atlante in breve", "The Atlas in brief"),
    ("guide.world.title", "Il mondo vivente", "The living world"),
    ("guide.world.lead", "Storia, Mondo libero e Creativa si giocano qui: un pianeta da riaccendere, distretto dopo distretto.", "Story, Open world and Creative are played here: a planet to rekindle, district by district."),
    ("guide.world.step.land.title", "Tocca la terra", "Touch the land"),
    ("guide.world.step.land.body", "Ogni terreno ha un carattere: fertile, ventoso, ricco di minerale. Il pannello propone le vocazioni dalla più adatta; le lampade accese dicono quanto renderà.", "Every piece of land has a character: fertile, windy, rich in ore. The panel suggests vocations, best first; the lit lamps tell how much it will yield."),
    ("guide.world.step.link.title", "Collega", "Connect"),
    ("guide.world.step.link.body", "Ogni distretto nuovo porta con sé una strada. Quando il traffico la intasa, aggiungi ferrovie; per gli altri continenti servono i porti.", "Every new district brings a road. When traffic chokes it, add railways; other continents need harbours."),
    ("guide.world.step.balance.title", "Tieni l’equilibrio", "Keep the balance"),
    ("guide.world.step.balance.body", "Energia e acqua si usano ogni settimana, cibo e materiali si mettono da parte. Un distretto scontento, alla lunga, passa ai vicini.", "Power and water are used every week, food and materials are stored. An unhappy district will, in time, go over to a neighbour."),
    ("guide.world.step.others.title", "Non sei solo", "You are not alone"),
    ("guide.world.step.others.body", "Tre nazioni crescono sullo stesso pianeta. Doni e patti le avvicinano; un bastione protegge dalle incursioni e apre la porta agli informatori.", "Three nations grow on the same planet. Gifts and pacts bring them closer; a bastion guards against raids and opens the door to informants."),
    ("guide.world.step.ruin.title", "Scendi nelle rovine", "Go down into the ruins"),
    ("guide.world.step.ruin.body", "Al centro delle terre bruciate dormono sette stazioni. Raccontano perché tutto si spense. Le riserve guariscono la terra intorno.", "Seven stations sleep at the heart of the ashen lands. They tell why everything went out. Sanctuaries heal the land around them."),
    ("guide.world.step.sky.title", "Torna in alto", "Go back up"),
    ("guide.world.step.sky.body", "Razzi, stazione, specchi, ascensore, Anello: ogni lancio parte dal cosmodromo e si vede partire.", "Rockets, station, mirrors, elevator, Ring: every launch leaves from the spaceport, and you see it go."),
    ("guide.world.keys", "Tasti: spazio per la pausa, 1–6 per le stanze del governo, H per la capitale, Q ed E per ruotare, Esc per chiudere.", "Keys: space to pause, 1–6 for the rooms of government, H for the capital, Q and E to turn, Esc to close."),
]

if __name__ == "__main__":
    merge(ENTRIES)
