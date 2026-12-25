import { readFileSync } from 'node:fs';
// a = richtige Antwort, u = Einheit, i = Erklärung nach der Runde.
// year: true -> Jahreszahl (Abstand zählt in Jahren, 40 Jahre daneben = 0 m, bei alten Ereignissen mehr).
const Q = (cat, q, a, u, i, extra = {}) => ({ cat, q, a, u, i, ...extra });
const Y = (cat, q, a, i) => Q(cat, q, a, '', i, { year: true });

const list = [
  // Weihnachten
  Q('Weihnachten', 'Wie viele Geschenke gibt es im Lied „The Twelve Days of Christmas“ insgesamt, wenn man alle zwölf Tage zusammenzählt?', 364, 'Geschenke', 'Jeden Tag kommen alle bisherigen Geschenke noch einmal dazu. Fast eins für jeden Tag im Jahr.'),
  Y('Weihnachten', 'In welchem Jahr wurde „Stille Nacht“ zum ersten Mal gesungen?', 1818, 'An Heiligabend in Oberndorf bei Salzburg, begleitet nur von einer Gitarre.'),
  Y('Weihnachten', 'In welchem Jahr kam „Kevin – Allein zu Haus“ in den USA ins Kino?', 1990, 'Im November 1990. Nach Deutschland kam der Film Anfang 1991.'),
  Y('Weihnachten', 'In welchem Jahr hatte „Drei Haselnüsse für Aschenbrödel“ in der Tschechoslowakei Premiere?', 1973, 'Gedreht wurde unter anderem an Schloss Moritzburg bei Dresden.'),
  Y('Weihnachten', 'In welchem Jahr hing der erste Adventskranz von Johann Hinrich Wichern?', 1839, 'In einem Heim für Kinder in Hamburg. Als Halter diente ein Wagenrad.'),
  Y('Weihnachten', 'In welchem Jahr erschien „Last Christmas“ von Wham!?', 1984, 'In Großbritannien reichte es damals nur für Platz 2. Auf Platz 1 stand „Do They Know It’s Christmas?“.'),
  Y('Weihnachten', 'In welchem Jahr erschien „All I Want for Christmas Is You“ von Mariah Carey?', 1994, 'Auf Platz 1 der US-Charts kam das Lied erst 25 Jahre später.'),
  Y('Weihnachten', 'In welchem Jahr wurde die erste SMS der Welt verschickt?', 1992, 'Am 3. Dezember. Der Text lautete „Merry Christmas“.'),
  Y('Weihnachten', 'In welchem Jahr wurde „Dinner for One“ fürs deutsche Fernsehen aufgezeichnet?', 1963, 'Seit 1972 stolpert Butler James jedes Jahr an Silvester über den Tigerkopf.'),

  Q('Weihnachten', 'Wie viele Zacken hat ein klassischer Herrnhuter Stern?', 25, 'Zacken', '17 viereckige und 8 dreieckige.'),
  Y('Weihnachten', 'In welchem Jahr zeichnete Haddon Sundblom seinen ersten Weihnachtsmann für Coca-Cola?', 1931, 'Rot gekleidete Weihnachtsmänner gab es aber schon vorher.'),
  Y('Weihnachten', 'In welchem Jahr bekam die Weihnachtsinsel im Indischen Ozean ihren Namen?', 1643, 'Ein englischer Kapitän segelte am 25. Dezember an ihr vorbei.'),
  Y('Weihnachten', 'In welchem Jahr kam „Tatsächlich… Liebe“ ins Kino?', 2003, 'Regie führte Richard Curtis. Es war sein erster Film als Regisseur.'),
  Y('Weihnachten', 'In welchem Jahr kam Disneys „Die Eiskönigin“ ins Kino?', 2013, 'Der zweite Teil folgte sechs Jahre später.'),

  // Tiere
  Q('Tiere', 'Wie viele Herzen hat ein Krake?', 3, 'Herzen', 'Zwei versorgen die Kiemen, eins den Rest des Körpers.'),
  Q('Tiere', 'Wie viele Halswirbel hat eine Giraffe?', 7, 'Halswirbel', 'Genauso viele wie ein Mensch, nur sind sie viel länger.'),
  Q('Tiere', 'Wie viele Monate ist eine Elefantenkuh schwanger?', 22, 'Monate', 'Rund 22 Monate. So lange trägt kein anderes Säugetier.'),
  Q('Tiere', 'Wie viele Zähne hat ein ausgewachsener Hund?', 42, 'Zähne', 'Zehn mehr als ein Mensch mit allen Weisheitszähnen.'),
  Q('Tiere', 'Wie viele Zähne hat eine ausgewachsene Katze?', 30, 'Zähne', 'Damit fängt und zerteilt sie ihre Beute.'),
  Q('Tiere', 'Wie viele Augen hat eine Honigbiene?', 5, 'Augen', 'Zwei große Facettenaugen und drei kleine Punktaugen auf der Stirn.'),
  Q('Tiere', 'Wie viele Beine hat eine Kellerassel?', 14, 'Beine', 'Sie ist kein Insekt, sondern ein Krebstier.'),
  Q('Tiere', 'Wie viele Tage brütet eine Henne, bis das Küken schlüpft?', 21, 'Tage', 'Ziemlich genau drei Wochen.'),

  Q('Tiere', 'Wie viele Arme hat ein Kalmar, die zwei langen Fangarme mitgezählt?', 10, 'Arme', 'Ein Krake hat nur acht.'),
  Q('Tiere', 'Wie viele Kammern hat der Magen einer Kuh?', 4, 'Kammern', 'Pansen, Netzmagen, Blättermagen und Labmagen.'),
  Q('Tiere', 'Wie viele Flügel hat ein Schmetterling?', 4, 'Flügel', 'Zwei vorne und zwei hinten.'),
  Q('Tiere', 'Wie viele Monate ist eine Stute trächtig?', 11, 'Monate', 'Das Fohlen steht meist schon in der ersten Stunde.'),
  Q('Tiere', 'Wie schnell kann ein Strauß rennen?', 70, 'km/h', 'Rund 70 km/h. Kein anderer Vogel läuft schneller.'),

  // Mensch
  Q('Mensch', 'Wie viele Knochen hat ein erwachsener Mensch?', 206, 'Knochen', 'Babys haben deutlich mehr. Viele wachsen später zusammen.'),
  Q('Mensch', 'Wie viele Knochen hat eine einzelne Hand?', 27, 'Knochen', 'Acht davon stecken allein in der Handwurzel.'),
  Q('Mensch', 'Wie viele Knochen hat ein einzelner Fuß?', 26, 'Knochen', 'Zusammen tragen sie dein ganzes Gewicht.'),
  Q('Mensch', 'Wie viele Zähne hat ein vollständiges Milchgebiss?', 20, 'Zähne', 'Erwachsene haben bis zu 32.'),
  Q('Mensch', 'Wie viele Chromosomen stecken in einer normalen menschlichen Körperzelle?', 46, 'Chromosomen', '23 Paare, je zur Hälfte von Mutter und Vater.'),
  Q('Mensch', 'Wie oft schlägt ein Herz an einem Tag, bei 70 Schlägen pro Minute?', 100800, 'Schläge', '70 mal 60 mal 24. Rund hunderttausend Schläge, jeden Tag.'),

  Q('Mensch', 'Wie viele Rippen hat ein Mensch normalerweise?', 24, 'Rippen', 'Zwölf Paare, bei Frauen und Männern gleich.'),
  Q('Mensch', 'Wie viele Blutgruppen gibt es, wenn man A, B, AB und 0 jeweils mit Rhesus plus und minus zählt?', 8, 'Blutgruppen', 'In Deutschland sind A positiv und 0 positiv am häufigsten.'),

  // Welt
  Q('Welt', 'Wie hoch ist der Eiffelturm mit Antennen?', 330, 'Meter', 'Seit 2022 sind es 330 Meter, dank einer neuen Antenne.'),
  Q('Welt', 'Wie hoch ist die Zugspitze?', 2962, 'Meter', 'Der höchste Berg Deutschlands.'),
  Q('Welt', 'Wie hoch ist der Mount Everest?', 8849, 'Meter', 'Genau 8.848,86 Meter, gemessen von China und Nepal im Jahr 2020.'),
  Q('Welt', 'Wie hoch ist der Kölner Dom?', 157, 'Meter', 'Von 1880 bis 1884 war er das höchste Gebäude der Welt.'),
  Q('Welt', 'Wie viele Stufen führen auf den Südturm des Kölner Doms?', 533, 'Stufen', 'Einen Aufzug für Besucher gibt es nicht.'),
  Q('Welt', 'Wie hoch ist der Burj Khalifa in Dubai?', 828, 'Meter', 'Das höchste Gebäude der Welt.'),
  Q('Welt', 'Wie hoch ist der Berliner Fernsehturm?', 368, 'Meter', 'Das höchste Bauwerk Deutschlands.'),
  Q('Welt', 'Wie lang ist der Rhein?', 1233, 'Kilometer', 'Er entspringt in der Schweiz und mündet in die Nordsee.'),
  Q('Welt', 'Wie groß ist die Fläche des Bodensees?', 536, 'Quadratkilometer', 'Er gehört zu Deutschland, Österreich und der Schweiz.'),
  Q('Welt', 'Wie viele Mitgliedsstaaten haben die Vereinten Nationen?', 193, 'Staaten', 'Zuletzt kam 2011 der Südsudan dazu.'),
  Q('Welt', 'Wie viele Kantone hat die Schweiz?', 26, 'Kantone', 'Der jüngste ist der Jura, seit 1979.'),
  Q('Welt', 'Wie viele Staaten grenzen an Deutschland?', 9, 'Nachbarstaaten', 'Dänemark, Polen, Tschechien, Österreich, Schweiz, Frankreich, Luxemburg, Belgien und die Niederlande.'),
  Q('Welt', 'Wie viele Zeitzonen hat Russland?', 11, 'Zeitzonen', 'Frankreich kommt mit seinen Überseegebieten sogar auf 12.'),
  Q('Welt', 'Wie lang ist der Äquator?', 40075, 'Kilometer', 'Zu Fuß wäre man ohne Pause fast ein Jahr unterwegs.'),

  Q('Welt', 'Wie viele Mitgliedsstaaten der Vereinten Nationen liegen in Afrika?', 54, 'Staaten', 'Mehr als auf jedem anderen Kontinent.'),
  Q('Welt', 'Wie hoch war die Cheops-Pyramide ursprünglich?', 147, 'Meter', 'Heute fehlt die Spitze, sie misst noch rund 139 Meter.'),
  Q('Welt', 'Wie hoch ist die Freiheitsstatue in New York mit Sockel?', 93, 'Meter', 'Die Figur allein ist rund 46 Meter hoch.'),
  Q('Welt', 'Wie viele Streifen hat die Flagge der USA?', 13, 'Streifen', 'Für die 13 Kolonien, die sich 1776 unabhängig erklärten.'),
  Q('Welt', 'Wie viele Sterne hat die Flagge der Europäischen Union?', 12, 'Sterne', 'Die Zahl hat nichts mit den Mitgliedsstaaten zu tun.'),
  Q('Welt', 'Wie viele Bundesländer hat Österreich?', 9, 'Bundesländer', 'Das kleinste ist die Hauptstadt Wien.'),
  Q('Welt', 'Wie hoch ist der Großglockner?', 3798, 'Meter', 'Der höchste Berg Österreichs.'),
  Q('Welt', 'Wie hoch ist das Matterhorn?', 4478, 'Meter', 'Es steht auf der Grenze zwischen der Schweiz und Italien.'),
  Q('Welt', 'Wie hoch ist der Kilimandscharo?', 5895, 'Meter', 'Der höchste Berg Afrikas, und trotzdem mit Eis am Gipfel.'),
  Q('Welt', 'Wie viele Kilometer lang ist die Chinesische Mauer mit allen Abschnitten und Nebenmauern?', 21196, 'Kilometer', 'So steht es in der amtlichen Vermessung von 2012.'),
  Q('Welt', 'Wie weit sind Berlin und München Luftlinie voneinander entfernt?', 504, 'Kilometer', 'Mit dem Auto sind es rund 80 Kilometer mehr.'),

  // Weltall
  Q('Weltall', 'Wie weit ist der Mond im Durchschnitt von der Erde entfernt?', 384400, 'Kilometer', 'Dazwischen würden alle anderen Planeten nebeneinander passen.'),
  Q('Weltall', 'Wie viele Sekunden braucht das Licht von der Sonne bis zur Erde?', 499, 'Sekunden', 'Gut acht Minuten.'),
  Q('Weltall', 'Wie viele Menschen betraten im Apollo-Programm den Mond?', 12, 'Menschen', 'Alle zwischen 1969 und 1972.'),
  Q('Weltall', 'Wie viele Erden passen nebeneinander in den Durchmesser der Sonne?', 109, 'Erden', 'Dem Volumen nach würde die Erde sogar mehr als eine Million Mal hineinpassen.'),
  Q('Weltall', 'Wie viele Tage braucht der Merkur für eine Runde um die Sonne?', 88, 'Tage', 'Dort hätte man etwa viermal pro Erdenjahr Geburtstag.'),
  Q('Weltall', 'Wie heiß ist es auf der Oberfläche der Venus im Durchschnitt?', 464, 'Grad Celsius', 'Heißer als auf dem Merkur, obwohl der näher an der Sonne ist.'),
  Q('Weltall', 'Wie schnell fliegt die Raumstation ISS um die Erde?', 27600, 'km/h', 'Eine Runde dauert nur rund 90 Minuten.'),

  Q('Weltall', 'Wie viele Planeten hat unser Sonnensystem?', 8, 'Planeten', 'Pluto gilt seit 2006 als Zwergplanet.'),
  Q('Weltall', 'Wie groß ist der Durchmesser des Mondes?', 3474, 'Kilometer', 'Etwa ein Viertel des Erddurchmessers.'),
  Q('Weltall', 'Wie viele Erdentage dauert ein Jahr auf dem Mars?', 687, 'Tage', 'Fast zwei Erdenjahre.'),
  Q('Weltall', 'Wie viele Kilometer schafft das Licht in einer Sekunde?', 299792, 'Kilometer', 'Das wäre in einer Sekunde mehr als siebenmal um die Erde.'),
  Q('Weltall', 'Alle wie viele Jahre kommt der Halleysche Komet ungefähr vorbei?', 76, 'Jahre', 'Das nächste Mal ist er im Jahr 2061 zu sehen.'),
  Y('Weltall', 'In welchem Jahr flog der erste Mensch ins All?', 1961, 'Juri Gagarin war nur 108 Minuten unterwegs.'),

  // Alltag
  Q('Alltag', 'Wie viele Karten hat ein Skatblatt?', 32, 'Karten', 'Vier Farben mit je acht Karten.'),
  Q('Alltag', 'Wie viele Tasten hat ein normales Klavier?', 88, 'Tasten', '52 weiße und 36 schwarze.'),
  Q('Alltag', 'Wie viele Punkte sind auf einem Würfel insgesamt?', 21, 'Punkte', 'Gegenüberliegende Seiten ergeben immer sieben.'),
  Q('Alltag', 'Wie viele Felder hat ein Monopoly-Brett rundherum?', 40, 'Felder', '28 davon kann man kaufen.'),
  Q('Alltag', 'Wie viele Spielsteine hat das klassische deutsche Scrabble?', 102, 'Steine', '100 Buchstaben und zwei Blankosteine.'),
  Q('Alltag', 'Wie viele Steine hat ein Dominospiel von 0 bis 6?', 28, 'Steine', 'Jede Kombination kommt genau einmal vor.'),
  Q('Alltag', 'Wie viele Karten hat das klassische UNO?', 108, 'Karten', 'Neuere Ausgaben haben 112.'),
  Q('Alltag', 'Wie viele Millimeter hoch ist ein DIN-A4-Blatt?', 297, 'Millimeter', 'Breit ist es 210 Millimeter.'),
  Q('Alltag', 'Wie viele Sekunden hat ein Tag?', 86400, 'Sekunden', '24 mal 60 mal 60.'),
  Q('Alltag', 'Wie viele Minuten hat eine Woche?', 10080, 'Minuten', '7 mal 24 mal 60.'),
  Q('Alltag', 'Wie viele Stunden hat ein Jahr mit 365 Tagen?', 8760, 'Stunden', 'Rund ein Drittel davon verschläft man.'),
  Q('Alltag', 'Auf wie viele Arten lassen sich zwei gleichfarbige LEGO-Steine mit 2 × 4 Noppen verbinden?', 24, 'Möglichkeiten', 'Bei sechs Steinen sind es schon 915.103.765.'),

  Q('Alltag', 'Wie viele Buchstaben hat das griechische Alphabet?', 24, 'Buchstaben', 'Von Alpha bis Omega.'),
  Q('Alltag', 'Wie viele Figuren stehen beim Schach am Anfang auf dem Brett?', 32, 'Figuren', 'Für jede Seite 16.'),
  Q('Alltag', 'Wie viele Zahlenfächer hat ein Roulette in Europa?', 37, 'Fächer', 'Die Zahlen 1 bis 36 und die Null.'),
  Q('Alltag', 'Wie viele Saiten hat eine große Konzertharfe?', 47, 'Saiten', 'Die C-Saiten sind rot und die F-Saiten schwarz oder blau.'),
  Q('Alltag', 'Wie viele Gramm wiegt eine 2-Euro-Münze?', 8.5, 'Gramm', 'Sie ist die schwerste Euro-Münze im normalen Umlauf.'),
  Q('Alltag', 'Bei wie viel Grad kocht Wasser auf dem Gipfel des Mount Everest?', 70, 'Grad Celsius', 'Rund 70 Grad, weil dort oben der Luftdruck so niedrig ist.'),
  Q('Alltag', 'Wie viele Millimeter Durchmesser hat eine 1-Euro-Münze?', 23.25, 'Millimeter', 'Die 50-Cent-Münze ist sogar etwas größer.'),

  // Sport & Technik
  Q('Sport & Technik', 'Wie breit ist ein Fußballtor?', 7.32, 'Meter', 'Das sind genau acht englische Yards.'),
  Q('Sport & Technik', 'In welcher Höhe hängt ein Basketballkorb?', 3.05, 'Meter', 'Genau zehn englische Fuß.'),
  Q('Sport & Technik', 'Wie viele Kilometer lang ist ein Marathon?', 42.195, 'Kilometer', 'Die Länge geht auf die Olympischen Spiele 1908 in London zurück.'),
  Q('Sport & Technik', 'Für wie viele Passagiere ist der Airbus A380 höchstens zugelassen?', 853, 'Passagiere', 'So eng bestuhlt ihn aber keine Airline.'),
  Q('Sport & Technik', 'Wie groß ist die Spannweite eines Airbus A380?', 79.8, 'Meter', 'Ein Fußballfeld ist meist nur rund 68 Meter breit.'),
  Q('Sport & Technik', 'Wie viele Meter weit war der erste Motorflug der Brüder Wright?', 37, 'Meter', 'Er dauerte 12 Sekunden und war kürzer als die Spannweite eines A380.'),
  Y('Sport & Technik', 'In welchem Jahr gelang den Brüdern Wright der erste Motorflug?', 1903, 'Am 17. Dezember in den Dünen bei Kitty Hawk.'),
  Q('Sport & Technik', 'Wie schnell ist der Schall in der Luft bei 20 Grad?', 343, 'Meter pro Sekunde', 'Darum donnert es etwa drei Sekunden nach dem Blitz, wenn er einen Kilometer entfernt ist.'),
  Y('Sport & Technik', 'In welchem Jahr kam das erste iPhone auf den Markt?', 2007, 'Einen App Store gab es damals noch nicht.'),
  Y('Sport & Technik', 'In welchem Jahr wurde das erste YouTube-Video hochgeladen?', 2005, 'Es heißt „Me at the zoo“ und zeigt einen Gründer vor Elefanten.'),

  Q('Sport & Technik', 'Wie hoch ist ein Fußballtor?', 2.44, 'Meter', 'Das sind genau acht englische Fuß.'),
  Q('Sport & Technik', 'Wie viele Sekunden brauchte Usain Bolt bei seinem Weltrekord über 100 Meter?', 9.58, 'Sekunden', 'Gelaufen 2009 in Berlin.'),
  Q('Sport & Technik', 'Wie viele Millimeter Durchmesser hat ein Loch beim Golf?', 108, 'Millimeter', 'Der Ball selbst misst knapp 43 Millimeter.'),
  Q('Sport & Technik', 'Wie weit sprang Mike Powell 1991 bei seinem Weltrekord im Weitsprung?', 8.95, 'Meter', 'Fünf Zentimeter weiter als Bob Beamon im Jahr 1968.'),
  Q('Sport & Technik', 'Wie viele Kilometer fährt man beim Ironman mit dem Rad?', 180, 'Kilometer', 'Davor kommen 3,8 Kilometer Schwimmen, danach ein Marathon.'),
  Q('Sport & Technik', 'Wie schnell flog die Concorde höchstens im Liniendienst?', 2179, 'km/h', 'Rund doppelt so schnell wie der Schall.'),
  Q('Sport & Technik', 'Wie viele Millimeter Durchmesser hat ein Tischtennisball?', 40, 'Millimeter', 'Bis zum Jahr 2000 waren es 38.'),
  Y('Sport & Technik', 'In welchem Jahr fand die erste Tour de France statt?', 1903, 'Damals gab es nur sechs Etappen, die längste hatte über 460 Kilometer.'),
  Y('Sport & Technik', 'In welchem Jahr meldete Carl Benz sein Auto zum Patent an?', 1886, 'Zwei Jahre später fuhr Bertha Benz damit von Mannheim nach Pforzheim.'),

  // Geschichte
  Y('Geschichte', 'In welchem Jahr sank die Titanic?', 1912, 'In der Nacht zum 15. April, auf ihrer ersten Fahrt.'),
  Y('Geschichte', 'In welchem Jahr fand das erste Oktoberfest statt?', 1810, 'Es begann mit einem Pferderennen zur Hochzeit von Kronprinz Ludwig.'),
  Y('Geschichte', 'In welchem Jahr lief die erste Tagesschau?', 1952, 'Am 26. Dezember, also am zweiten Weihnachtstag.'),
  Y('Geschichte', 'In welchem Jahr erschien der erste Harry-Potter-Band auf Englisch?', 1997, 'Die erste gebundene Auflage hatte nur 500 Exemplare.'),
  Y('Geschichte', 'In welchem Jahr betrat zum ersten Mal ein Mensch den Mond?', 1969, 'Neil Armstrong am 21. Juli deutscher Zeit.'),
  Q('Geschichte', 'Wie viele Jahre stand die Berliner Mauer?', 28, 'Jahre', 'Von August 1961 bis November 1989.'),
  Q('Geschichte', 'Wie viele Jahre war Elisabeth II. Königin?', 70, 'Jahre', 'Von 1952 bis 2022, länger als jeder andere Mensch auf dem britischen Thron.'),
  Y('Geschichte', 'In welchem Jahr kam Christoph Kolumbus in Amerika an?', 1492, 'Er dachte bis zu seinem Tod, er sei in Asien gewesen.'),
  Y('Geschichte', 'In welchem Jahr wurde der Eiffelturm fertig?', 1889, 'Eigentlich sollte er nach 20 Jahren wieder abgebaut werden.'),
  Y('Geschichte', 'In welchem Jahr kamen in Deutschland die Euro-Scheine und -Münzen?', 2002, 'Als Buchgeld gab es den Euro schon drei Jahre früher.'),
  Y('Geschichte', 'In welchem Jahr ging Wikipedia online?', 2001, 'Die deutsche Ausgabe startete nur zwei Monate nach der englischen.'),
  Y('Geschichte', 'In welchem Jahr lief „Die Sendung mit der Maus“ zum ersten Mal?', 1971, 'Damals hieß sie noch „Lach- und Sachgeschichten für Fernsehanfänger“.'),
  Y('Geschichte', 'In welchem Jahr hatte Micky Maus mit „Steamboat Willie“ Premiere?', 1928, 'Es war einer der ersten Zeichentrickfilme mit passendem Ton.'),
  Y('Geschichte', 'In welchem Jahr erschien der erste Asterix-Comic?', 1959, 'Zuerst als Fortsetzung in der französischen Zeitschrift „Pilote“.'),
  Y('Geschichte', 'In welchem Jahr meldete LEGO den Stein mit den Noppen zum Patent an, wie wir ihn heute kennen?', 1958, 'Steine von damals passen noch heute auf die neuen.'),
];

// Der große Vorrat liegt in fragen.json, jede Frage mit Quelle (src) und Beleg aus Wikipedia.
// Neue Fragen nur hinten anhängen: Die Nummer merkt sich, was eine Runde schon gespielt hat.
list.push(...JSON.parse(readFileSync(new URL('./fragen.json', import.meta.url), 'utf8')));

// Zu unbekannt für eine Familienrunde (Rückmeldung vom 25.12.2026). Abgeschaltet statt gelöscht, damit alle Nummern gleich bleiben.
const TOO_HARD = new Set('11 12 128 132 136 141 147 148 151 153 156 160 163 164 169 181 183 185 189 194 198 200 201 202 206 211 212 216 220 222 224 228 232 243 245 247 256 258 269 279 281 290 291 296 304 306 326 327 341 343 344 345 348 351 352 353 356 357 361 368 386 387 388 397 398 401 402 405 406 407 410 411 414 415 418 426 427 434 435 436 461 468 469 470 493 498 524 527 543 550 556 559 560 574 576 582 584 587 588 590 594 602 607 608 609 611 612 613 614 619 622 624 625 626 627 650 651 652 682 686 688 701 703 704 706 709 710 505'.split(' ').map(Number));

// Nur im deutschsprachigen Raum bekannt (Zugspitze, Kölner Dom …): kommt nur in deutschen Gruppenspielen dran.
const DE_ONLY = new Set('5 37 39 40 42 55 56 60 149 174 178 180 186 187 188 196 197 235 239 272'.split(' ').map(Number));

export const questions = list.map((q, n) => ({ id: 'q' + (n + 1), ...q, active: !TOO_HARD.has(n + 1), de: DE_ONLY.has(n + 1) }));
export const categories = [...new Set(list.map(q => q.cat))];
