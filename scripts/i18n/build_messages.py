"""The builder's tray and the dock. Run: python3 scripts/i18n/build_messages.py"""

ENTRIES = [
    ("build.title", "Costruisci", "Build"),
    ("build.where", "Dove costruire", "Where to build"),
    ("build.works", "Opere", "Works"),
    ("build.close", "Chiudi il cantiere", "Close the builder"),
    ("build.slots", "Cantieri {used}/{total}", "Sites {used}/{total}"),
    ("build.underWay", "In costruzione", "Under way"),
    ("build.weeks", "{weeks, plural, =1 {1 settimana} other {# settimane}}",
     "{weeks, plural, =1 {1 week} other {# weeks}}"),
    ("build.done", "Completato", "Complete"),
    ("build.locked", "Bloccato", "Locked"),
    ("build.start", "Costruisci · {price} · {weeks} sett.", "Build · {price} · {weeks} wk"),
    ("build.upgrade", "Amplia · {price} · {weeks} sett.", "Expand · {price} · {weeks} wk"),
    ("panelResearch.board.title", "Ricerca", "Research"),
    ("panelResearch.board.close", "Chiudi la ricerca", "Close research"),
    ("panelResearch.board.count", "{done} di {total}", "{done} of {total}"),
    ("panelResearch.board.hide", "Nascondi le scoperte fatte", "Hide what is discovered"),
]

if __name__ == "__main__":
    from _merge import merge

    merge(ENTRIES)
