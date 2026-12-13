# Lernkartei – Grundlagen der Berufsbildung

Karteikarten-App im Browser (ohne Installation, ohne Server).

**Öffnen:** `index.html` im Browser öffnen – oder über GitHub Pages (siehe unten).

Optimiert fürs Handy, läuft genauso am Desktop:
- **Handy:** große Bewertungs-Tasten unten im Daumenbereich, Karte antippen = umdrehen,
  nach links/rechts wischen = blättern, Filter zum Ein-/Ausklappen.
  Über „Zum Home-Bildschirm hinzufügen“ wird sie wie eine App installiert und funktioniert dann auch offline.
- **Desktop:** alle Filter sichtbar, Bedienung auch per Tastatur.

## Funktionen

- **Filter** (kombinierbar, Mehrfachauswahl möglich):
  - Tag 1–7 oder alle (der heutige Tag ist gestrichelt markiert)
  - Niveau 1–3 oder alle
  - Status: Gewusst / Unsicher / Nicht gewusst / Offen oder alle
- **Bewerten:** jede Karte als ✓ Gewusst, ~ Unsicher oder ✗ Nicht gewusst einteilen
- **Neu einteilen:** eine Karte lässt sich jederzeit anders bewerten (in der Lern- und der Listenansicht).
  In der Liste hebt ein zweiter Klick auf dieselbe Bewertung sie wieder auf.
- **Rückgängig:** macht den letzten Schritt rückgängig (auch ein Zurücksetzen)
- **Fortschritt zurücksetzen:** nur für die gefilterten Karten (Tag/Niveau) oder komplett
- **Fälle:** eigener Bereich mit 27 Fallbeispielen (Situation + Aufgaben), Musterlösung zum Einblenden,
  Filter nach Tag und Autor, Feld zum Notieren der eigenen Antwort (wird gespeichert)
- **Mischen**, Listenansicht mit allen Antworten, Countdown bis zur Prüfung
- Tastatur: Leertaste = umdrehen · 1/2/3 = bewerten · ←/→ = blättern · U = rückgängig

Der Fortschritt wird im Browser gespeichert (`localStorage`) – also pro Gerät/Browser.

## Karten bearbeiten

Die Karten stehen in `karteikarten.json`, die Fallbeispiele in `fallbeispiele.json`.
Die App liest `karteikarten.js` bzw. `fallbeispiele.js`
(damit sie auch direkt per Doppelklick ohne Server läuft). Nach einer Änderung neu erzeugen:

```bash
python3 -c "import json;d=json.load(open('karteikarten.json'));open('karteikarten.js','w').write('// Automatisch aus karteikarten.json erzeugt – nicht von Hand bearbeiten.\nwindow.KARTEIKARTEN = '+json.dumps(d,ensure_ascii=False,indent=1)+';\n')"
python3 -c "import json;d=json.load(open('fallbeispiele.json'));open('fallbeispiele.js','w').write('// Automatisch aus fallbeispiele.json erzeugt – nicht von Hand bearbeiten.\nwindow.FALLBEISPIELE = '+json.dumps(d,ensure_ascii=False,indent=1)+';\n')"
```

## GitHub Pages

Settings → Pages → *Deploy from a branch* → Branch `main`, Ordner `/ (root)`.
Danach ist die App unter `https://<benutzername>.github.io/lernkartei/` erreichbar (auch am Handy).
