"""Recalcule synthese.reussite, synthese.score_global et synthese.rang pour data/aides.json.

Taux de réussite estimé (10 à 85 %) : part de 50 % puis ajuste selon
  - la difficulté pour un débutant (1 à 5),
  - la concurrence (1 à 5) et la demande (1 à 5) trouvées dans l'analyse de marché,
  - l'âge de l'aide (nouvelle, jeune = créneau idéal, mature, en fin),
  - les résultats des concurrents (développé, stable, mort dans l'œuf),
  - un agrément obligatoire pour toi, une mise de départ obligatoire.

Score global sur 100 : 25 % gain mensuel estimé (plafonné à 10 000 €), 15 % automatisation,
10 % sans habilitation, 10 % accessibilité, 15 % facilité pour un débutant, 10 % petite mise de départ,
15 % taux de réussite. Une aide dont le score était 0 (fermée, sans texte, sans gain) reste à 0.
"""
import json, math, re, sys, datetime
TODAY = datetime.date.today()

p = sys.argv[1] if len(sys.argv) > 1 else 'data/aides.json'
a = json.load(open(p))

PHASE = {
    'nouvelle': (2, "Aide toute nouvelle : peu de concurrents, mais personne n'a encore montré ce qui marche."),
    'jeune': (10, "Aide sortie il y a 3 à 12 mois : le créneau idéal, des concurrents ont déjà défriché et montré ce qui marche."),
    'mature': (0, "Aide installée depuis longtemps : marché connu, il faut se démarquer."),
    'fin': (-18, "Aide en fin de vie ou budget qui s'épuise : beaucoup en ont déjà profité."),
}
RES = {
    'developpe': (6, "Les concurrents se sont développés : la demande est réelle."),
    'stable': (0, "Les concurrents tiennent sans exploser."),
    'mort': (-12, "Des concurrents ont arrêté : le marché semble mort dans l'œuf."),
    'inconnu': (-2, "On ne sait pas encore si les autres ont réussi : à vérifier."),
}


def reussite(s):
    m = s.get('marche') or {}
    if not m:
        return None
    f, t = [], 50
    def add(nom, pts, txt):
        nonlocal t
        t += pts
        f.append({'nom': nom, 'effet': '+' if pts > 0 else '-' if pts < 0 else '=', 'pts': pts, 'texte': txt})
    d = s.get('difficulte') or 3
    DT = {1: 'Très facile pour un débutant.', 2: 'Facile pour un débutant.', 3: 'Difficulté moyenne pour un débutant.',
          4: 'Difficile pour un débutant.', 5: 'Très difficile pour un débutant.'}
    add('Difficulté', (3 - d) * 8, DT.get(d, f'Difficulté {d} sur 5.') + ' Voir la case Difficulté pour le détail.')
    c = m.get('concurrence') or 3
    add('Concurrence', (3 - c) * 5, (m.get('concurrence_texte') or '').strip() or f'Concurrence {c} sur 5.')
    q = m.get('demande') or 3
    add('Demande', (q - 3) * 7, (m.get('demande_texte') or '').strip() or f'Demande {q} sur 5.')
    phase = m.get('phase')
    dep = m.get('aide_depuis') or ''
    if re.match(r'^\d{4}-\d{2}', dep) and phase != 'fin':
        mois = (TODAY.year - int(dep[:4])) * 12 + TODAY.month - int(dep[5:7])
        phase = 'nouvelle' if mois < 3 else 'jeune' if mois <= 12 else 'mature'
        m['phase'] = phase
    ph = PHASE.get(phase, (0, ''))
    add("Âge de l'aide", ph[0], ph[1])
    r = RES.get(m.get('resultats_concurrents'), (0, ''))
    add('Résultats des concurrents', r[0], r[1])
    if any(h.get('obligatoire') and h.get('pour_qui') == 'toi' and 'siret' not in (h.get('nom') or '').lower()
           and 'micro' not in (h.get('nom') or '').lower() for h in s.get('habilitations') or []):
        add('Agrément pour toi', -8, "Tu dois obtenir toi-même un agrément ou un certificat avant de démarrer.")
    if s.get('invest_obligatoire') and (s.get('invest_max') or 0) > 2000:
        add('Mise de départ', -5, "Il faut avancer de l'argent avant de gagner.")
    t = max(10, min(85, round(t)))
    return {'base': 50, 'taux': t, 'niveau': 'bon' if t >= 60 else 'moyen' if t >= 40 else 'faible', 'facteurs': f}


def sc(x):
    s = x['synthese']
    if not s.get('score_global'):
        return 0
    g = ((s.get('gain_min') or 0) + (s.get('gain_max') or 0)) / 2 * (s.get('volume_mois') or 0)
    D = (5 - (s.get('difficulte') or 5)) / 4
    I = max(0, 1 - math.log10(1 + (s.get('invest_max') or 0)) / math.log10(20001))
    C = ((x.get('opportunite') or {}).get('accessibilite') or 0) / 10
    R = ((s.get('reussite') or {}).get('taux') or 40) / 85
    return max(1, round(100 * (.25 * min(1, g / 10000) + .15 * (s.get('automatisation') or 0) / 10
                              + .10 * (s.get('habilitation') or 0) / 10 + .10 * C + .15 * D + .10 * I + .15 * R)))


for x in a:
    r = reussite(x['synthese'])
    if r:
        x['synthese']['reussite'] = r
for x in a:
    x['synthese']['score_global'] = sc(x)
for i, x in enumerate(sorted(a, key=lambda x: -x['synthese']['score_global'])):
    x['synthese']['rang'] = i + 1
json.dump(a, open(p, 'w'), ensure_ascii=False, indent=1)
