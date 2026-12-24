import type { Exercise, Kind } from '../lib/types'

export const MUSCLES = ['Brust', 'Latissimus', 'Oberer Rücken', 'Unterer Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme', 'Bauch', 'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden', 'Adduktoren', 'Nacken'] as const
export const EQUIPMENT = ['Langhantel', 'Kurzhantel', 'Maschine', 'Kabelzug', 'Körpergewicht', 'Kettlebell', 'SZ-Stange', 'Multipresse', 'Trap-Bar', 'Band', 'Sonstiges'] as const
export const KINDS: { id: Kind; label: string }[] = [
  { id: 'weight', label: 'Gewicht und Wiederholungen' },
  { id: 'bw', label: 'Eigengewicht und Wiederholungen' },
  { id: 'bwplus', label: 'Eigengewicht mit Zusatzgewicht' },
  { id: 'assist', label: 'Unterstütztes Eigengewicht' },
  { id: 'time', label: 'Zeit' },
  { id: 'distance', label: 'Distanz' },
]
const M: Record<string, string> = { br: 'Brust', la: 'Latissimus', or: 'Oberer Rücken', ur: 'Unterer Rücken', sc: 'Schultern', bi: 'Bizeps', tr: 'Trizeps', ua: 'Unterarme', ba: 'Bauch', qu: 'Quadrizeps', bb: 'Beinbeuger', ge: 'Gesäß', wa: 'Waden', ad: 'Adduktoren', na: 'Nacken' }
const Q: Record<string, string> = { LH: 'Langhantel', KH: 'Kurzhantel', MA: 'Maschine', KZ: 'Kabelzug', KG: 'Körpergewicht', KB: 'Kettlebell', SZ: 'SZ-Stange', MP: 'Multipresse', TB: 'Trap-Bar', BD: 'Band', SO: 'Sonstiges' }
const K: Record<string, Kind> = { g: 'weight', b: 'bw', p: 'bwplus', a: 'assist', t: 'time', d: 'distance' }

// id | Deutsch | Englisch | primär | sekundär | Equipment | Typ (u = einseitig) | Ausführung
const RAW = `
bankdruecken|Bankdrücken|Barbell Bench Press|br|tr,sc|LH|g|Schulterblätter zusammenziehen, Stange kontrolliert zur unteren Brust senken und senkrecht über die Schultern drücken.
schraegbankdruecken|Schrägbankdrücken|Incline Barbell Bench Press|br|sc,tr|LH|g|Bank auf 30 Grad stellen, Stange zum oberen Brustbereich führen, Ellbogen etwa 60 Grad zum Rumpf.
negativbankdruecken|Negativbankdrücken|Decline Barbell Bench Press|br|tr|LH|g|Füße fixieren, Stange zur unteren Brust senken und ohne Schwung drücken.
enges-bankdruecken|Enges Bankdrücken|Close-Grip Bench Press|tr|br,sc|LH|g|Schulterbreit greifen, Ellbogen nah am Körper halten, vollständig strecken.
kh-bankdruecken|Kurzhantel-Bankdrücken|Dumbbell Bench Press|br|tr,sc|KH|g|Hanteln neben der Brust senken, bis die Oberarme parallel zum Boden sind, dann zusammenführend drücken.
kh-schraegbank|Kurzhantel-Schrägbankdrücken|Incline Dumbbell Press|br|sc,tr|KH|g|Bank auf 30 Grad, Hanteln auf Höhe der oberen Brust senken und nach oben innen drücken.
kh-negativ|Kurzhantel-Negativbankdrücken|Decline Dumbbell Press|br|tr|KH|g|Auf der Negativbank Schulterblätter fixieren und die Hanteln zur unteren Brust führen.
boden-druecken|Bodendrücken|Floor Press|tr|br,sc|LH|g|Auf dem Boden liegend senken, bis die Oberarme aufliegen, kurz pausieren, dann drücken.
kh-fliegende|Fliegende|Dumbbell Fly|br|sc|KH|g|Ellbogen leicht gebeugt halten, Arme weit öffnen und in einem Bogen über der Brust schließen.
kh-fliegende-schraeg|Schräge Fliegende|Incline Dumbbell Fly|br|sc|KH|g|Bank auf 30 Grad, Dehnung kontrolliert aufbauen und die Hanteln im Bogen zusammenführen.
butterfly|Butterfly|Pec Deck|br|sc|MA|g|Sitz so einstellen, dass die Griffe auf Brusthöhe liegen. Arme langsam öffnen und schließen.
brustpresse|Brustpresse|Machine Chest Press|br|tr,sc|MA|g|Griffe auf Brusthöhe, Schulterblätter am Polster lassen und ohne Einrasten strecken.
brustpresse-schraeg|Schräge Brustpresse|Incline Machine Press|br|sc,tr|MA|g|Griffe auf Höhe der oberen Brust einstellen und gleichmäßig nach oben drücken.
mp-bankdruecken|Bankdrücken an der Multipresse|Smith Machine Bench Press|br|tr,sc|MP|g|Bank so ausrichten, dass die Stange auf die untere Brust trifft, dann gerade nach oben drücken.
mp-schraegbank|Schrägbankdrücken an der Multipresse|Smith Machine Incline Press|br|sc,tr|MP|g|Bank auf 30 Grad, Stange zur oberen Brust führen, Handgelenke gerade halten.
kabel-cross|Cable Crossover|Cable Crossover|br|sc|KZ|g|Einen Schritt vor den Turm treten, Arme im Bogen vor der Brust zusammenführen.
kabel-cross-tief|Cable Crossover von unten|Low-to-High Cable Fly|br|sc|KZ|g|Rollen unten einstellen, Hände in einem Bogen vor die obere Brust führen.
kabel-fly-liegend|Fliegende am Kabel liegend|Lying Cable Fly|br|sc|KZ|g|Auf der Bank zwischen den Türmen liegen und die Arme gegen konstanten Zug schließen.
liegestuetz|Liegestütze|Push-Up|br|tr,sc,ba|KG|b|Körper in einer Linie halten, Brust bis knapp über den Boden senken und hochdrücken.
liegestuetz-gewicht|Liegestütze mit Zusatzgewicht|Weighted Push-Up|br|tr,sc,ba|KG|p|Gewicht mittig auf dem oberen Rücken platzieren, Rumpf fest anspannen.
liegestuetz-eng|Enge Liegestütze|Diamond Push-Up|tr|br,sc|KG|b|Hände unter der Brust zusammenführen, Ellbogen nah am Körper beugen.
dips|Dips|Dip|br|tr,sc|KG|p|Oberkörper leicht nach vorn neigen, bis zur Parallele der Oberarme senken und strecken.
dips-trizeps|Trizeps-Dips|Triceps Dip|tr|br,sc|KG|p|Oberkörper aufrecht halten, Ellbogen eng führen und vollständig strecken.
dips-assist|Unterstützte Dips|Assisted Dip|br|tr,sc|MA|a|Unterstützungsgewicht wählen, kontrolliert senken und ohne Schwung hochdrücken.
dips-maschine|Dip-Maschine|Seated Dip Machine|tr|br|MA|g|Griffe neben der Hüfte, Schultern tief halten und nach unten strecken.
pullover-kh|Kurzhantel-Überzug|Dumbbell Pullover|la|br,tr|KH|g|Quer auf der Bank liegen, Hantel mit leicht gebeugten Armen hinter den Kopf senken.
klimmzuege|Klimmzüge|Pull-Up|la|bi,or|KG|p|Schulterbreit im Obergriff hängen, Schulterblätter senken und das Kinn über die Stange ziehen.
klimmzuege-unter|Klimmzüge im Untergriff|Chin-Up|la|bi,or|KG|p|Schulterbreiter Untergriff, Brust zur Stange führen und vollständig aushängen.
klimmzuege-neutral|Klimmzüge im Neutralgriff|Neutral-Grip Pull-Up|la|bi,or|KG|p|Handflächen zueinander, Ellbogen nach unten vorn ziehen.
klimmzuege-assist|Unterstützte Klimmzüge|Assisted Pull-Up|la|bi,or|MA|a|Unterstützungsgewicht wählen, vollständig aushängen und ohne Schwung ziehen.
latzug|Latzug|Lat Pulldown|la|bi,or|KZ|g|Leicht zurücklehnen, Stange zur oberen Brust ziehen, Ellbogen Richtung Boden führen.
latzug-eng|Enger Latzug|Close-Grip Lat Pulldown|la|bi,or|KZ|g|Parallelgriff zur oberen Brust ziehen und die Schultern dabei tief halten.
latzug-unter|Latzug im Untergriff|Reverse-Grip Pulldown|la|bi|KZ|g|Schulterbreiter Untergriff, Ellbogen eng am Körper nach unten führen.
latzug-einarmig|Einarmiger Latzug|Single-Arm Lat Pulldown|la|bi|KZ|gu|Griff von oben zur Hüfte ziehen, Rumpf dabei ruhig halten.
latzug-maschine|Latzugmaschine|Machine Pulldown|la|bi,or|MA|g|Griffe gleichmäßig nach unten ziehen und langsam zurückführen.
ueberzug-kabel|Überzug am Kabel|Straight-Arm Pulldown|la|tr|KZ|g|Arme fast gestreckt lassen und die Stange im Bogen zu den Oberschenkeln ziehen.
ueberzug-maschine|Überzugmaschine|Pullover Machine|la|br|MA|g|Ellbogen in die Polster drücken und den Hebel im vollen Bewegungsradius führen.
rudern-lh|Langhantelrudern|Barbell Row|or|la,bi,ur|LH|g|Oberkörper auf etwa 45 Grad vorbeugen, Rücken gerade, Stange zum Bauchnabel ziehen.
rudern-pendlay|Pendlay-Rudern|Pendlay Row|or|la,bi,ur|LH|g|Stange vor jeder Wiederholung am Boden ablegen und explosiv zur Brust ziehen.
rudern-kh|Kurzhantelrudern|One-Arm Dumbbell Row|la|or,bi|KH|gu|Eine Hand abstützen, Hantel zur Hüfte ziehen, Oberkörper nicht verdrehen.
rudern-brustgestuetzt|Brustgestütztes Rudern|Chest-Supported Row|or|la,bi|KH|g|Mit der Brust auf der Schrägbank liegen und die Hanteln zur Taille ziehen.
rudern-kabel|Rudern am Kabelzug|Seated Cable Row|or|la,bi|KZ|g|Aufrecht sitzen, Griff zum Bauch ziehen und die Schulterblätter zusammenführen.
rudern-kabel-weit|Breites Rudern am Kabelzug|Wide-Grip Cable Row|or|sc,bi|KZ|g|Breiter Obergriff, Stange zur unteren Brust ziehen, Ellbogen nach außen.
rudern-maschine|Rudermaschine sitzend|Machine Row|or|la,bi|MA|g|Brustpolster einstellen, Griffe zurückziehen und kurz halten.
rudern-tbar|T-Bar-Rudern|T-Bar Row|or|la,bi,ur|LH|g|Rücken gerade, Griff zum Brustbein ziehen und kontrolliert ablassen.
rudern-kabel-einarmig|Einarmiges Rudern am Kabel|Single-Arm Cable Row|la|or,bi|KZ|gu|Griff zur Hüfte ziehen, Schulterblatt am Ende bewusst zurücknehmen.
rudern-meadows|Meadows Row|Meadows Row|la|or,bi|LH|gu|Neben dem Stangenende stehen und die Hantelstange zur Hüfte ziehen.
rudern-koerper|Umgekehrtes Rudern|Inverted Row|or|la,bi|KG|b|Unter der Stange hängen, Körper gerade halten und die Brust zur Stange ziehen.
rudern-mp|Rudern an der Multipresse|Smith Machine Row|or|la,bi|MP|g|Oberkörper vorbeugen und die geführte Stange zum Bauch ziehen.
face-pulls|Face Pulls|Face Pull|sc|or|KZ|g|Seil auf Gesichtshöhe zu den Schläfen ziehen und die Hände nach außen drehen.
reverse-butterfly|Reverse Butterfly|Reverse Pec Deck|sc|or|MA|g|Arme auf Schulterhöhe nach hinten öffnen, ohne die Schultern hochzuziehen.
reverse-fly-kh|Vorgebeugtes Seitheben|Bent-Over Reverse Fly|sc|or|KH|g|Oberkörper fast waagerecht, Hanteln mit leicht gebeugten Armen seitlich anheben.
reverse-fly-kabel|Reverse Fly am Kabel|Cable Reverse Fly|sc|or|KZ|g|Kabel über Kreuz greifen und die Arme auf Schulterhöhe öffnen.
kreuzheben|Kreuzheben|Deadlift|ur|ge,bb,or|LH|g|Stange über dem Mittelfuß, Rücken neutral, Beine drücken und die Hüfte am Ende strecken.
kreuzheben-sumo|Sumo-Kreuzheben|Sumo Deadlift|ge|ad,qu,ur|LH|g|Breiter Stand, Hände innerhalb der Beine, Knie nach außen drücken.
kreuzheben-trap|Kreuzheben mit Trap-Bar|Trap Bar Deadlift|qu|ge,ur,bb|TB|g|Mittig in der Stange stehen, Brust aufrecht und den Boden wegdrücken.
kreuzheben-defizit|Defizit-Kreuzheben|Deficit Deadlift|ur|ge,bb|LH|g|Auf einer Erhöhung von zwei bis fünf Zentimetern stehen und sauber anheben.
kreuzheben-rack|Rack Pulls|Rack Pull|ur|or,ge|LH|g|Stange auf Kniehöhe ablegen, Hüfte strecken und den Rücken stabil halten.
rdl|Rumänisches Kreuzheben|Romanian Deadlift|bb|ge,ur|LH|g|Knie leicht gebeugt, Hüfte nach hinten schieben und die Stange nah am Bein führen.
rdl-kh|Rumänisches Kreuzheben mit Kurzhanteln|Dumbbell Romanian Deadlift|bb|ge,ur|KH|g|Hanteln nah an den Beinen senken, bis eine deutliche Dehnung spürbar ist.
rdl-einbeinig|Einbeiniges Kreuzheben|Single-Leg Romanian Deadlift|bb|ge|KH|gu|Auf einem Bein stehen, freies Bein nach hinten strecken und die Hüfte gerade halten.
kreuzheben-gestreckt|Kreuzheben mit gestreckten Beinen|Stiff-Leg Deadlift|bb|ur,ge|LH|g|Beine fast gestreckt, Stange kontrolliert bis unter das Knie führen.
good-morning|Good Mornings|Good Morning|bb|ur,ge|LH|g|Stange auf dem oberen Rücken, Hüfte nach hinten schieben, Rücken gerade lassen.
rueckenstrecker|Rückenstrecker|Back Extension|ur|ge,bb|KG|p|Hüfte am Polsterrand, Oberkörper senken und bis zur geraden Linie aufrichten.
rueckenstrecker-maschine|Rückenstrecker-Maschine|Back Extension Machine|ur|ge|MA|g|Polster auf Schulterblatthöhe und langsam gegen den Widerstand strecken.
reverse-hyper|Reverse Hyperextension|Reverse Hyperextension|ge|bb,ur|MA|g|Oberkörper auf dem Polster fixieren und die Beine kontrolliert nach hinten heben.
shrugs-lh|Shrugs mit Langhantel|Barbell Shrug|na|ua|LH|g|Schultern gerade nach oben ziehen, kurz halten und langsam senken.
shrugs-kh|Shrugs mit Kurzhanteln|Dumbbell Shrug|na|ua|KH|g|Arme gestreckt, Schultern Richtung Ohren ziehen, nicht kreisen.
schulterdruecken|Schulterdrücken|Overhead Press|sc|tr,ba|LH|g|Im Stand Rumpf und Gesäß anspannen, Stange dicht am Gesicht nach oben drücken.
schulterdruecken-sitz|Schulterdrücken sitzend|Seated Barbell Press|sc|tr|LH|g|Rücken am Polster, Stange bis Kinnhöhe senken und nach oben drücken.
schulterdruecken-kh|Kurzhantel-Schulterdrücken|Dumbbell Shoulder Press|sc|tr|KH|g|Hanteln auf Ohrhöhe senken und leicht zueinander nach oben drücken.
schulterdruecken-arnold|Arnold Press|Arnold Press|sc|tr|KH|g|Mit den Handflächen zum Körper beginnen und beim Drücken nach außen drehen.
schulterpresse|Schulterpresse|Machine Shoulder Press|sc|tr|MA|g|Griffe auf Schulterhöhe einstellen, Rücken am Polster lassen.
schulterdruecken-mp|Schulterdrücken an der Multipresse|Smith Machine Shoulder Press|sc|tr|MP|g|Bank leicht vor der Stange platzieren und bis Kinnhöhe senken.
push-press|Push Press|Push Press|sc|tr,qu|LH|g|Kurz in die Knie gehen und den Schwung aus den Beinen in die Stange übertragen.
landmine-press|Landmine Press|Landmine Press|sc|br,tr|LH|gu|Stangenende vor der Schulter halten und schräg nach vorn oben drücken.
seitheben|Seitheben|Lateral Raise|sc|na|KH|g|Arme leicht gebeugt bis auf Schulterhöhe anheben, Ellbogen führt die Bewegung.
seitheben-kabel|Seitheben am Kabel|Cable Lateral Raise|sc|na|KZ|gu|Kabel hinter oder vor dem Körper führen und den Arm bis Schulterhöhe heben.
seitheben-maschine|Seithebemaschine|Lateral Raise Machine|sc|na|MA|g|Ellbogen gegen die Polster drücken und bis Schulterhöhe anheben.
frontheben|Frontheben|Front Raise|sc|br|KH|g|Hanteln nacheinander oder gemeinsam bis auf Augenhöhe heben.
frontheben-kabel|Frontheben am Kabel|Cable Front Raise|sc|br|KZ|g|Seil zwischen den Beinen greifen und bis auf Schulterhöhe führen.
aufrecht-rudern|Aufrechtes Rudern|Upright Row|sc|na,bi|SZ|g|Breit greifen und die Stange bis zur unteren Brust ziehen, Ellbogen führen.
aussenrotation|Außenrotation am Kabel|Cable External Rotation|sc||KZ|gu|Ellbogen am Körper fixieren und den Unterarm langsam nach außen drehen.
y-heben|Y-Heben|Y-Raise|sc|or|KH|g|Auf der Schrägbank liegen und die Arme gestreckt in Y-Form anheben.
bizeps-lh|Langhantel-Curls|Barbell Curl|bi|ua|LH|g|Ellbogen am Körper fixieren, Stange ohne Schwung bis zur Schulter führen.
bizeps-sz|SZ-Curls|EZ-Bar Curl|bi|ua|SZ|g|Schulterbreiter Griff, Oberarme ruhig halten und langsam senken.
bizeps-kh|Bizepscurls|Dumbbell Curl|bi|ua|KH|g|Handflächen beim Heben nach oben drehen, Ellbogen bleiben am Körper.
bizeps-hammer|Hammercurls|Hammer Curl|bi|ua|KH|g|Handflächen zeigen zueinander, Handgelenke gerade halten.
bizeps-schraeg|Schrägbank-Curls|Incline Dumbbell Curl|bi|ua|KH|g|Bank auf 60 Grad, Arme hinter dem Körper hängen lassen und sauber curlen.
bizeps-konzentration|Konzentrationscurls|Concentration Curl|bi|ua|KH|gu|Oberarm am Innenschenkel abstützen und die Hantel zur Schulter führen.
bizeps-scott|Scottcurls|Preacher Curl|bi|ua|SZ|g|Oberarme vollständig auf das Polster legen, unten nicht überstrecken.
bizeps-scott-maschine|Bizepsmaschine|Machine Preacher Curl|bi|ua|MA|g|Achse der Maschine auf Ellbogenhöhe einstellen.
bizeps-kabel|Bizepscurls am Kabel|Cable Curl|bi|ua|KZ|g|Einen Schritt zurücktreten und die Stange mit ruhigen Oberarmen anheben.
bizeps-kabel-hammer|Hammercurls am Seil|Rope Hammer Curl|bi|ua|KZ|g|Seil neutral greifen und oben leicht auseinanderziehen.
bizeps-bayesian|Bayesian Curls|Bayesian Cable Curl|bi|ua|KZ|gu|Mit dem Rücken zum Kabelturm stehen, Arm hinter dem Körper starten.
bizeps-spider|Spider Curls|Spider Curl|bi|ua|SZ|g|Mit der Brust auf der Schrägbank liegen, Arme senkrecht hängen lassen.
bizeps-reverse|Reverse Curls|Reverse Curl|ua|bi|SZ|g|Obergriff, Handgelenke gerade und Ellbogen am Körper.
trizeps-kabel|Trizepsdrücken am Kabel|Triceps Pushdown|tr||KZ|g|Oberarme am Körper fixieren und die Stange bis zur vollen Streckung drücken.
trizeps-seil|Trizepsdrücken am Seil|Rope Pushdown|tr||KZ|g|Unten das Seil auseinanderziehen und kurz halten.
trizeps-ueberkopf-kabel|Überkopf-Trizepsstrecken am Kabel|Overhead Cable Extension|tr||KZ|g|Mit dem Rücken zum Turm stehen und die Arme über Kopf strecken.
trizeps-ueberkopf-kh|Überkopf-Trizepsstrecken|Overhead Dumbbell Extension|tr||KH|g|Hantel mit beiden Händen hinter den Kopf senken, Ellbogen zeigen nach oben.
trizeps-french|French Press|Skull Crusher|tr||SZ|g|Stange zur Stirn oder knapp dahinter senken, Oberarme bleiben ruhig.
trizeps-kh-liegend|Liegendes Trizepsstrecken|Lying Dumbbell Extension|tr||KH|g|Hanteln neben den Kopf senken und aus den Ellbogen strecken.
trizeps-einarmig|Einarmiges Trizepsdrücken|Single-Arm Pushdown|tr||KZ|gu|Griff neben der Hüfte nach unten strecken, Schulter ruhig halten.
trizeps-kickback|Trizeps-Kickbacks|Triceps Kickback|tr||KH|gu|Oberkörper vorbeugen, Oberarm waagerecht halten und strecken.
trizeps-maschine|Trizepsmaschine|Triceps Extension Machine|tr||MA|g|Oberarme auf das Polster legen und gleichmäßig strecken.
trizeps-jm|JM Press|JM Press|tr|br|LH|g|Mischung aus engem Bankdrücken und French Press, Stange Richtung Kinn senken.
unterarm-curl|Unterarmcurls|Wrist Curl|ua||LH|g|Unterarme auf der Bank ablegen und nur die Handgelenke bewegen.
unterarm-reverse|Reverse Unterarmcurls|Reverse Wrist Curl|ua||LH|g|Obergriff, Unterarme ablegen und die Handrücken anheben.
farmers-walk|Farmers Walk|Farmer's Walk|ua|na,ba|KH|d|Aufrecht gehen, Schultern tief halten und kurze, zügige Schritte setzen.
dead-hang|Aushängen an der Stange|Dead Hang|ua|la|KG|t|Schulterbreit greifen und mit aktiven Schultern hängen.
kniebeugen|Kniebeugen|Back Squat|qu|ge,ad,ur|LH|g|Stange auf dem oberen Rücken, Knie über den Fußspitzen, mindestens bis zur Parallele senken.
kniebeugen-lowbar|Low-Bar-Kniebeugen|Low-Bar Squat|qu|ge,bb,ur|LH|g|Stange tiefer auf den hinteren Schultern ablegen und die Hüfte stärker beugen.
frontkniebeugen|Frontkniebeugen|Front Squat|qu|ge,ba|LH|g|Stange auf den vorderen Schultern, Ellbogen hoch und Oberkörper aufrecht.
kniebeugen-goblet|Goblet Squats|Goblet Squat|qu|ge,ba|KH|g|Hantel vor der Brust halten und tief zwischen die Knie setzen.
kniebeugen-mp|Kniebeugen an der Multipresse|Smith Machine Squat|qu|ge|MP|g|Füße leicht vor der Stange platzieren und gleichmäßig senken.
kniebeugen-pause|Pausen-Kniebeugen|Pause Squat|qu|ge,ur|LH|g|In der tiefsten Position zwei Sekunden halten, dann explosiv aufstehen.
kniebeugen-koerper|Kniebeugen ohne Gewicht|Bodyweight Squat|qu|ge|KG|b|Fersen am Boden lassen und die Hüfte unter Kniehöhe senken.
hackenschmidt|Hackenschmidt-Kniebeugen|Hack Squat|qu|ge|MA|g|Rücken am Polster, Füße schulterbreit und tief senken.
pendulum-squat|Pendulum Squat|Pendulum Squat|qu|ge|MA|g|Rücken und Hüfte am Polster lassen, der Bogenbahn kontrolliert folgen.
belt-squat|Belt Squat|Belt Squat|qu|ge|MA|g|Gewicht am Gürtel, aufrecht bleiben und tief beugen.
sissy-squat|Sissy Squats|Sissy Squat|qu||KG|p|Hüfte gestreckt lassen und die Knie weit nach vorn schieben.
beinpresse|Beinpresse|Leg Press|qu|ge,ad|MA|g|Füße schulterbreit, Schlitten bis 90 Grad senken, Knie nicht einrasten.
beinpresse-einbeinig|Einbeinige Beinpresse|Single-Leg Press|qu|ge|MA|gu|Fuß mittig platzieren, Becken am Polster lassen.
beinstrecker|Beinstrecker|Leg Extension|qu||MA|g|Drehachse auf Kniehöhe einstellen, oben kurz halten und langsam senken.
beinstrecker-einbeinig|Einbeiniger Beinstrecker|Single-Leg Extension|qu||MA|gu|Hüfte fest im Sitz halten und jedes Bein einzeln strecken.
beinbeuger|Beinbeuger liegend|Lying Leg Curl|bb|wa|MA|g|Polster knapp über der Ferse, Hüfte auf der Bank lassen und beugen.
beinbeuger-sitzend|Beinbeuger sitzend|Seated Leg Curl|bb|wa|MA|g|Oberschenkel mit dem Polster fixieren und die Fersen nach unten ziehen.
beinbeuger-stehend|Beinbeuger stehend|Standing Leg Curl|bb||MA|gu|Oberschenkel ruhig halten und die Ferse zum Gesäß führen.
nordic-curl|Nordic Curls|Nordic Hamstring Curl|bb|ge|KG|b|Füße fixieren und den gestreckten Körper so langsam wie möglich senken.
ghr|Glute Ham Raise|Glute Ham Raise|bb|ge,ur|KG|p|Knie hinter dem Polster, Körper gerade halten und aus dem Beinbeuger hochziehen.
ausfallschritte|Ausfallschritte|Dumbbell Lunge|qu|ge,bb|KH|gu|Großer Schritt nach vorn, hinteres Knie bis kurz über den Boden senken.
ausfallschritte-gehend|Gehende Ausfallschritte|Walking Lunge|qu|ge,bb|KH|gu|Schritt für Schritt nach vorn gehen, Oberkörper aufrecht.
ausfallschritte-rueck|Rückwärtige Ausfallschritte|Reverse Lunge|ge|qu,bb|KH|gu|Nach hinten treten, Gewicht auf der vorderen Ferse halten.
ausfallschritte-lh|Ausfallschritte mit Langhantel|Barbell Lunge|qu|ge,bb|LH|gu|Stange auf dem oberen Rücken, Schrittlänge konstant halten.
bulgarian|Bulgarische Kniebeugen|Bulgarian Split Squat|qu|ge,ad|KH|gu|Hinteren Fuß auf der Bank ablegen und senkrecht nach unten beugen.
step-ups|Step-ups|Step-Up|qu|ge|KH|gu|Ganzen Fuß auf die Box setzen und ohne Abstoßen aufsteigen.
hip-thrust|Hip Thrusts|Barbell Hip Thrust|ge|bb,qu|LH|g|Schulterblätter auf der Bank, Hüfte voll strecken und oben kurz halten.
hip-thrust-maschine|Hip-Thrust-Maschine|Hip Thrust Machine|ge|bb|MA|g|Gurt über der Hüfte schließen und bis zur vollen Streckung drücken.
glute-bridge|Glute Bridge|Glute Bridge|ge|bb|LH|g|Auf dem Boden liegen, Fersen nah am Gesäß und die Hüfte strecken.
kickback-kabel|Kickbacks am Kabel|Cable Kickback|ge|bb|KZ|gu|Bein aus der Hüfte nach hinten führen, Rücken ruhig halten.
kickback-maschine|Glute-Maschine|Glute Kickback Machine|ge|bb|MA|gu|Fuß auf der Platte und das Bein nach hinten strecken.
pull-through|Cable Pull-Through|Cable Pull-Through|ge|bb|KZ|g|Seil zwischen den Beinen greifen und die Hüfte nach vorn strecken.
abduktion|Abduktorenmaschine|Hip Abduction Machine|ge||MA|g|Knie gegen den Widerstand nach außen drücken und langsam zurückführen.
adduktion|Adduktorenmaschine|Hip Adduction Machine|ad||MA|g|Beine kontrolliert schließen und in der Dehnung nicht abfedern.
copenhagen|Copenhagen Plank|Copenhagen Plank|ad|ba|KG|tu|Oberes Bein auf der Bank ablegen und den Körper seitlich stützen.
waden-stehend|Wadenheben stehend|Standing Calf Raise|wa||MA|g|Fersen tief absenken, auf die Zehenspitzen drücken und oben halten.
waden-sitzend|Wadenheben sitzend|Seated Calf Raise|wa||MA|g|Polster auf den Oberschenkeln, volle Dehnung nutzen.
waden-beinpresse|Wadenheben an der Beinpresse|Leg Press Calf Raise|wa||MA|g|Nur die Fußballen auflegen und aus dem Sprunggelenk drücken.
waden-einbeinig|Einbeiniges Wadenheben|Single-Leg Calf Raise|wa||KH|gu|Auf einer Stufe stehen und den vollen Bewegungsumfang nutzen.
waden-mp|Wadenheben an der Multipresse|Smith Machine Calf Raise|wa||MP|g|Fußballen auf einer Scheibe oder Stufe platzieren.
tibialis|Schienbeinheben|Tibialis Raise|wa||KG|b|Rücken an der Wand, Fußspitzen so weit wie möglich anheben.
plank|Unterarmstütz|Plank|ba|ur|KG|t|Ellbogen unter den Schultern, Körper in einer Linie halten.
side-plank|Seitstütz|Side Plank|ba|ge|KG|tu|Auf einem Unterarm stützen und die Hüfte oben halten.
hollow-hold|Hollow Hold|Hollow Hold|ba||KG|t|Unteren Rücken in den Boden drücken, Arme und Beine knapp über dem Boden.
beinheben-haengend|Hängendes Beinheben|Hanging Leg Raise|ba|ua|KG|p|Ohne Schwung die Beine bis zur Waagerechten heben.
knieheben|Hängendes Knieheben|Hanging Knee Raise|ba|ua|KG|b|Knie zur Brust ziehen und das Becken am Ende einrollen.
beinheben-liegend|Beinheben liegend|Lying Leg Raise|ba||KG|b|Unteren Rücken am Boden halten und die Beine langsam senken.
crunch|Crunches|Crunch|ba||KG|b|Schulterblätter vom Boden lösen und die Rippen Richtung Becken führen.
crunch-kabel|Crunches am Kabel|Cable Crunch|ba||KZ|g|Kniend das Seil neben dem Kopf halten und den Rumpf einrollen.
crunch-maschine|Bauchmaschine|Ab Crunch Machine|ba||MA|g|Bewegung aus dem Bauch führen, nicht mit den Armen ziehen.
situps|Sit-ups|Decline Sit-Up|ba||KG|p|Auf der Negativbank kontrolliert ab- und wieder aufrollen.
ab-wheel|Ab Wheel|Ab Wheel Rollout|ba|la|SO|b|Kniend nach vorn rollen, Hohlkreuz vermeiden.
russian-twist|Russian Twist|Russian Twist|ba||KG|p|Oberkörper zurücklehnen und den Rumpf von Seite zu Seite drehen.
pallof|Pallof Press|Pallof Press|ba||KZ|gu|Griff vor der Brust strecken und der Drehung widerstehen.
holzhacker|Holzhacker am Kabel|Cable Woodchop|ba|sc|KZ|gu|Griff diagonal über den Körper ziehen, Hüfte stabil halten.
dead-bug|Dead Bug|Dead Bug|ba||KG|b|Gegengleich Arm und Bein strecken, unterer Rücken bleibt am Boden.
mountain-climbers|Mountain Climbers|Mountain Climber|ba|qu|KG|t|In der Stützposition die Knie abwechselnd zur Brust ziehen.
kb-swing|Kettlebell Swings|Kettlebell Swing|ge|bb,ur|KB|g|Aus der Hüfte beschleunigen, Arme locker bis auf Brusthöhe schwingen lassen.
kb-goblet|Kettlebell Goblet Squat|Kettlebell Goblet Squat|qu|ge,ba|KB|g|Kettlebell am Griff vor der Brust halten und tief beugen.
kb-clean-press|Kettlebell Clean and Press|Kettlebell Clean and Press|sc|tr,ge|KB|gu|Kettlebell zur Schulter bringen und ohne Pause über Kopf drücken.
kb-tgu|Turkish Get-up|Turkish Get-Up|ba|sc,ge|KB|gu|Kettlebell über Kopf halten und in klaren Schritten aufstehen.
kb-rudern|Kettlebell-Rudern|Kettlebell Row|la|or,bi|KB|gu|Vorgebeugt abstützen und die Kettlebell zur Hüfte ziehen.
power-clean|Power Clean|Power Clean|or|ge,bb,na|LH|g|Stange explosiv beschleunigen und in leichter Beugung auf den Schultern auffangen.
clean-jerk|Stoßen|Clean and Jerk|sc|qu,ge,or|LH|g|Umsetzen, kurz stabilisieren und die Stange mit Beineinsatz über Kopf stoßen.
reissen|Reißen|Snatch|or|sc,qu,ge|LH|g|Breit greifen und die Stange in einer Bewegung über Kopf führen.
hang-clean|Hang Clean|Hang Clean|or|ge,na|LH|g|Aus dem Hang über dem Knie beschleunigen und umsetzen.
thruster|Thruster|Thruster|qu|sc,tr|LH|g|Frontkniebeuge und Überkopfdrücken in einer fließenden Bewegung.
schlitten|Schlitten schieben|Sled Push|qu|ge,wa|SO|d|Arme gestreckt, Körper nach vorn geneigt und kräftig aus den Beinen schieben.
box-jumps|Box Jumps|Box Jump|qu|ge,wa|SO|b|Mit beiden Füßen abspringen, weich landen und absteigen.
wandsitz|Wandsitz|Wall Sit|qu||KG|t|Rücken an der Wand, Knie im rechten Winkel halten.
battle-ropes|Battle Ropes|Battle Ropes|sc|ba,ua|SO|t|Knie leicht gebeugt und die Seile gleichmäßig in Wellen bewegen.
nackenheben|Nackenbeugen|Neck Curl|na||SO|g|Auf dem Rücken liegend den Kopf langsam und mit wenig Gewicht anheben.
band-pull-apart|Band Pull-Aparts|Band Pull-Apart|sc|or|BD|b|Band auf Schulterhöhe mit gestreckten Armen auseinanderziehen.
band-aussenrotation|Außenrotation mit Band|Band External Rotation|sc||BD|bu|Ellbogen am Körper halten und das Band nach außen ziehen.
kabel-huefte|Hüftabduktion am Kabel|Cable Hip Abduction|ge||KZ|gu|Bein gestreckt zur Seite führen, Oberkörper ruhig halten.
`.trim()

export const LIBRARY: Exercise[] = RAW.split('\n').map(l => {
  const [id, de, en, p, s, q, k, desc] = l.split('|')
  return { id, de, en, primary: M[p], secondary: s ? s.split(',').map(x => M[x]) : [], equipment: Q[q], kind: K[k[0]], unilateral: k[1] === 'u', desc }
})
