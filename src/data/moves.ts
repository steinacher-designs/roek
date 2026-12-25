import type { MoveCat, RoutineStep, Template } from '../lib/types'

export const CATS: MoveCat[] = ['Cardio', 'Mobilisation', 'Dynamisches Dehnen', 'Aktivierung', 'Dehnen']
export interface Move { id: string; name: string; cat: MoveCat; mode: 'time' | 'reps' | 'dist'; amount: number; side?: boolean; area: string; how: string; gear?: string; own?: boolean; rounds?: number; rest?: number | null; note?: string }
// id | Name | Kategorie | Bereich | Vorgabe (t Sekunden, r Wiederholungen, s = je Seite) | Gerät | Ausführung
const RAW = `
rudern|Rudermaschine|C|Ganzer Körper|t300|Rudermaschine|Locker beginnen. Erst die Beine strecken, dann Oberkörper und Arme ziehen.
laufband|Laufband|C|Beine|t300|Laufband|Zügig gehen, dann locker traben. Du solltest dich noch unterhalten können.
rad|Fahrradergometer|C|Beine|t300|Fahrradergometer|Leichter Widerstand, gleichmäßiger Tritt. Das Knie bleibt unten leicht gebeugt.
crosstrainer|Crosstrainer|C|Ganzer Körper|t300|Crosstrainer|Aufrecht bleiben und Arme aktiv mitnehmen.
treppe|Stufenlauf am Gerät|C|Beine|t180|Stepper|Ganzen Fuß aufsetzen und nicht auf die Griffe stützen.
seilspringen|Seilspringen|C|Ganzer Körper|t60|Springseil|Kleine Sprünge aus den Fußgelenken, die Handgelenke drehen das Seil.
jumping-jacks|Jumping Jacks|C|Ganzer Körper|t45||Weich landen, Arme vollständig über den Kopf führen.
marsch|Marschieren auf der Stelle|C|Ganzer Körper|t60||Knie auf Hüfthöhe heben, Arme gegengleich mitschwingen.
knieheben|Kniehebelauf|C|Beine|t30||Aufrecht bleiben, auf dem Vorfuß landen, Knie bis auf Hüfthöhe.
anfersen|Anfersen|C|Beine|t30||Fersen Richtung Gesäß führen, Knie zeigen nach unten.
butt-lauf|Lockeres Einlaufen|C|Beine|t300||Sehr ruhiges Tempo, Schultern locker lassen.
einrollen|Lockeres Einrollen|C|Beine|t300|Fahrrad|Kleiner Gang, hohe Trittfrequenz ohne Druck.
skipping|Hopserlauf|C|Beine|t30||Aus dem Fußgelenk abdrücken, das andere Knie hochziehen.
schattenboxen|Schattenboxen|C|Oberkörper|t60||Locker schlagen und die Hüfte mitdrehen.
armkreisen-v|Armkreisen vorwärts|M|Schultern|t30||Arme gestreckt, mit kleinen Kreisen beginnen und größer werden.
armkreisen-r|Armkreisen rückwärts|M|Schultern|t30||Gleiche Bewegung nach hinten, Brust bleibt offen.
schulterkreisen|Schulterkreisen|M|Schultern|r10||Schultern langsam hoch, nach hinten und tief führen.
schulterrotation|Schulterrotation|M|Schultern|r15|Band|Ellbogen am Körper, Unterarme gegen das Band nach außen drehen.
stab-ueberkopf|Schulterdurchzug mit Stab|M|Schultern|r10|Stab oder Band|Breit greifen und den Stab mit gestreckten Armen über den Kopf nach hinten führen.
wall-slides|Wall Slides|M|Schultern|r10||Rücken und Unterarme an der Wand, Arme langsam nach oben schieben.
brust-oeffner|Brustwirbelsäule öffnen|M|Rücken|r8s||Im Vierfüßlerstand eine Hand an den Kopf, Ellbogen zur Decke drehen.
faden|Durchfädeln|M|Rücken|r8s||Im Vierfüßlerstand den Arm unter dem Körper durchschieben, dann weit nach oben öffnen.
cat-cow|Cat Cow|M|Rücken|r10||Im Vierfüßlerstand Wirbel für Wirbel rund werden und wieder ins Hohlkreuz gehen.
rumpfdrehen|Rumpfdrehen im Stand|M|Rücken|r10s||Hüfte ruhig halten, Oberkörper locker von Seite zu Seite drehen.
huftkreisen|Hüftkreisen|M|Hüfte|r10s||Hände an die Hüfte, große langsame Kreise.
hueft-90|90/90-Hüftwechsel|M|Hüfte|r8s||Im Sitz beide Knie gebeugt, Knie langsam von einer zur anderen Seite kippen.
hueft-cars|Hüftrotation im Stand|M|Hüfte|r5s||Knie heben, nach außen öffnen und nach hinten führen. Becken bleibt ruhig.
frosch|Froschposition schaukeln|M|Hüfte|r10||Knie weit öffnen und das Gesäß langsam nach hinten schieben.
handgelenk|Handgelenksmobilisation|M|Handgelenke|t30||Hände auf den Boden, Gewicht langsam in alle Richtungen verlagern.
sprunggelenk|Sprunggelenksmobilisation|M|Sprunggelenke|r12s||Knie über die Zehen schieben, die Ferse bleibt am Boden.
nacken|Nacken mobilisieren|M|Nacken|r6s||Kopf langsam zur Seite neigen und drehen, ohne Schwung.
tiefe-hocke|Tiefe Hocke halten|M|Hüfte|t30||Fersen am Boden, mit den Ellbogen die Knie sanft nach außen drücken.
beinpendeln-v|Beinpendeln vor und zurück|D|Hüfte|r12s||An der Wand abstützen, Bein locker aus der Hüfte schwingen.
beinpendeln-s|Beinpendeln seitlich|D|Hüfte|r12s||Bein vor dem Körper von Seite zu Seite schwingen.
ausfallschritte|Ausfallschritte|D|Beine|r8s||Langer Schritt, hinteres Knie fast zum Boden, aufrecht bleiben.
ausfall-drehung|Ausfallschritt mit Drehung|D|Beine|r6s||Im Ausfallschritt den Oberkörper zum vorderen Bein drehen.
seit-ausfall|Seitlicher Ausfallschritt|D|Beine|r8s||Gewicht auf eine Seite verlagern, das andere Bein bleibt gestreckt.
worlds-greatest|World's Greatest Stretch|D|Ganzer Körper|r5s||Weiter Ausfallschritt, Ellbogen zum Boden, dann den Arm zur Decke öffnen.
inchworm|Raupengang|D|Ganzer Körper|r6||Aus dem Stand mit den Händen in den Stütz wandern und zurück.
kniezug|Knie zur Brust im Gehen|D|Hüfte|r8s||Bei jedem Schritt ein Knie zur Brust ziehen und groß werden.
gestreckt-kick|Gestreckte Beinkicks|D|Beine|r8s||Gestrecktes Bein zur gegenüberliegenden Hand führen.
quad-gehen|Ferse zum Gesäß im Gehen|D|Beine|r8s||Fuß greifen, kurz ziehen, nächster Schritt.
down-dog|Herabschauender Hund im Wechsel|D|Beine|r10s||Fersen abwechselnd Richtung Boden drücken.
arm-schwung|Armschwünge vor der Brust|D|Oberkörper|r15||Arme weit öffnen und vor der Brust überkreuzen.
band-pull|Band Pull-Aparts|A|Oberer Rücken|r15|Band|Band auf Schulterhöhe mit gestreckten Armen auseinanderziehen.
scap-pushup|Scapular Push-ups|A|Schultern|r12||Im Stütz nur die Schulterblätter zusammen- und auseinanderführen.
scap-pull|Schulterblattzug im Hang|A|Rücken|r8|Klimmzugstange|Im Hang nur die Schulterblätter nach unten ziehen, Arme bleiben gestreckt.
face-pull-band|Face Pulls mit Band|A|Schultern|r15|Band|Band zur Stirn ziehen, Ellbogen hoch, Daumen nach hinten.
liegestuetz|Liegestütze|A|Brust|r8||Körper gerade, Brust kontrolliert senken. Bei Bedarf auf den Knien.
ytw|Y-T-W in Bauchlage|A|Oberer Rücken|r8||Arme nacheinander in Y, T und W heben, Daumen zeigen nach oben.
air-squats|Air Squats|A|Beine|r15||Hüftbreiter Stand, Fersen am Boden, aufrecht in die Tiefe.
glute-bridge|Glute Bridges|A|Gesäß|r12||Fersen in den Boden drücken, oben das Gesäß anspannen.
glute-einbein|Einbeinige Glute Bridge|A|Gesäß|r8s||Ein Bein gestreckt, Becken bleibt gerade.
monster-walk|Seitliche Schritte mit Band|A|Gesäß|r10s|Miniband|Leicht in die Knie, Band bleibt immer auf Spannung.
clamshell|Muschel mit Band|A|Gesäß|r12s|Miniband|Auf der Seite liegend das obere Knie öffnen, Füße bleiben zusammen.
bird-dog|Bird Dog|A|Rumpf|r8s||Arm und gegenüberliegendes Bein strecken, Rücken bleibt ruhig.
dead-bug|Dead Bug|A|Rumpf|r8s||Unteren Rücken in den Boden drücken, Arm und Bein gegengleich absenken.
plank|Unterarmstütz|A|Rumpf|t30||Gerade Linie von Kopf bis Ferse, Bauch fest.
side-plank|Seitstütz|A|Rumpf|t20s||Hüfte hoch, Körper bildet eine Linie.
hip-hinge|Hüftbeuge ohne Gewicht|A|Beine|r12||Hände an die Hüfte, Gesäß nach hinten schieben, Rücken gerade.
waden|Wadenheben|A|Waden|r15||Langsam hoch, oben kurz halten.
pogo|Kleine Sprünge auf der Stelle|A|Waden|t20||Steife Fußgelenke, kurze Bodenkontakte.
dehn-brust|Brust an der Wand|S|Brust|t30s||Unterarm an die Wand, Körper langsam wegdrehen.
dehn-lat|Latissimus am Rahmen|S|Rücken|t30s||Rahmen greifen, Hüfte nach hinten schieben und lang werden.
dehn-schulter|Schulter quer|S|Schultern|t30s||Arm vor der Brust zum Körper ziehen, Schulter bleibt tief.
dehn-trizeps|Trizeps über Kopf|S|Arme|t30s||Ellbogen hinter den Kopf führen und sanft nachdrücken.
dehn-quad|Vorderer Oberschenkel|S|Beine|t30s||Ferse zum Gesäß, Becken nach vorn kippen.
dehn-hueftbeuger|Hüftbeuger im Kniestand|S|Hüfte|t40s||Becken aufrichten, dann nach vorn schieben.
dehn-beinbeuger|Hinterer Oberschenkel|S|Beine|t40s||Bein gestreckt vorn, mit geradem Rücken nach vorn beugen.
dehn-taube|Taube|S|Gesäß|t45s||Vorderes Schienbein quer, hinteres Bein lang, ruhig atmen.
dehn-waden|Wade an der Wand|S|Waden|t30s||Hinteres Bein gestreckt, Ferse am Boden.
dehn-adduktoren|Schmetterling|S|Hüfte|t45||Fußsohlen zusammen, Knie sinken lassen.
kindshaltung|Kindshaltung|S|Rücken|t60||Gesäß auf die Fersen, Arme lang nach vorn, ruhig atmen.
dehn-drehung|Liegende Drehung|S|Rücken|t40s||Knie zur Seite sinken lassen, Schultern bleiben am Boden.
dehn-kobra|Kobra|S|Bauch|t30||Oberkörper aufrichten, Becken bleibt am Boden.
atmen|Ruhig ausatmen|S|Ganzer Körper|t60||Vier Sekunden ein, sechs Sekunden aus.
`.trim()
const K: Record<string, MoveCat> = { C: 'Cardio', M: 'Mobilisation', D: 'Dynamisches Dehnen', A: 'Aktivierung', S: 'Dehnen' }
export const MOVES: Move[] = RAW.split('\n').map(l => { const [id, name, c, area, v, gear, how] = l.split('|'); return { id, name, cat: K[c], area, mode: v[0] === 't' ? 'time' : 'reps', amount: parseInt(v.slice(1)), side: v.endsWith('s') || undefined, gear: gear || undefined, how } })
export const moveById = new Map(MOVES.map(m => [m.id, m]))
export const stepOf = (m: Move, id: string, o: Partial<RoutineStep> = {}): RoutineStep => ({ id, move: m.own ? null : m.id, name: m.name, cat: m.cat, mode: m.mode, sec: m.mode === 'time' ? m.amount : null, reps: m.mode === 'reps' ? m.amount : null, dist: m.mode === 'dist' ? m.amount : null, side: !!m.side, rounds: m.rounds ?? 1, rest: m.rest ?? null, ...(m.note ? { note: m.note } : {}), gear: m.gear ?? null, how: m.own ? m.how || null : null, ...o })

/** Schritt: Kennung, optional mit eigener Menge */
const R = (id: string, name: string, role: Template['role'], desc: string, l: (string | [string, number])[], order: number): Template => ({ id: `rt-${id}`, name, color: '#8E8A5E', sport: 'other', desc, muscles: [], items: [], order, role, steps: l.map((x, i) => { const [k, n] = Array.isArray(x) ? x : [x, null]; const m = moveById.get(k)!; return stepOf(n == null ? m : { ...m, amount: n }, `${id}-${i}`) }) })
export const ROUTINES: Template[] = [
  R('basic', 'Basic Warm-up', 'warm', 'Kurz und für jedes Training', [['marsch', 60], 'jumping-jacks', 'armkreisen-v', 'armkreisen-r', 'huftkreisen', ['air-squats', 12]], 100),
  R('upper', 'Upper Body', 'warm', 'Schultern, Brust und Rücken', [['rudern', 300], 'armkreisen-v', 'armkreisen-r', 'schulterrotation', 'cat-cow', 'scap-pushup', 'band-pull', 'handgelenk'], 101),
  R('lower', 'Lower Body', 'warm', 'Hüfte, Knie und Sprunggelenke', [['rad', 240], 'beinpendeln-v', 'huftkreisen', ['sprunggelenk', 10], 'glute-bridge', 'air-squats', ['ausfallschritte', 6]], 102),
  R('full', 'Full Body', 'warm', 'Einmal alles', [['rudern', 240], 'cat-cow', 'worlds-greatest', 'armkreisen-r', ['beinpendeln-v', 10], 'band-pull', 'glute-bridge', 'air-squats'], 103),
  R('push', 'Push Warm-up', 'warm', 'Brust, Schultern, Trizeps', [['rudern', 240], 'armkreisen-v', 'armkreisen-r', 'schulterrotation', 'scap-pushup', 'band-pull', 'liegestuetz'], 104),
  R('pull', 'Pull Warm-up', 'warm', 'Rücken und Bizeps', [['rudern', 240], 'cat-cow', 'faden', 'schulterkreisen', 'band-pull', 'scap-pull'], 105),
  R('legs', 'Legs Warm-up', 'warm', 'Beine und Gesäß', [['rad', 240], 'beinpendeln-v', 'hueft-90', ['sprunggelenk', 10], 'glute-bridge', 'air-squats', ['ausfallschritte', 6]], 106),
  R('run', 'Running Warm-up', 'warm', 'Vor dem Laufen', [['butt-lauf', 120], ['beinpendeln-v', 10], ['huftkreisen', 6], 'knieheben', 'anfersen', 'skipping'], 107),
  R('cycle', 'Cycling Warm-up', 'warm', 'Vor dem Radfahren', [['einrollen', 90], ['huftkreisen', 6], ['beinpendeln-v', 10], 'cat-cow', 'glute-bridge'], 108),
  R('cool-upper', 'Cool-down Oberkörper', 'cool', 'Brust, Schultern und Rücken dehnen', ['dehn-brust', 'dehn-lat', 'dehn-schulter', 'dehn-trizeps', 'kindshaltung'], 120),
  R('cool-lower', 'Cool-down Beine', 'cool', 'Beine und Hüfte dehnen', ['dehn-quad', 'dehn-hueftbeuger', 'dehn-beinbeuger', 'dehn-taube', 'dehn-waden'], 121),
  R('mobility', 'Mobility Routine', 'mob', 'Beweglichkeit für zwischendurch', ['cat-cow', 'faden', 'hueft-90', 'worlds-greatest', 'tiefe-hocke', 'stab-ueberkopf', 'sprunggelenk', 'atmen'], 122),
  R('stretch', 'Stretching am Abend', 'mob', 'Ruhig dehnen, ganzer Körper', ['dehn-hueftbeuger', 'dehn-beinbeuger', 'dehn-taube', 'dehn-brust', 'dehn-drehung', 'kindshaltung', 'atmen'], 123),
]
