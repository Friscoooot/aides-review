"""Recalcule synthese.score_global et synthese.rang pour data/aides.json.
Score sur 100 : 30 % gain mensuel estimé (plafonné à 10 000 €), 20 % automatisation,
15 % sans habilitation, 10 % accessibilité, 15 % facilité pour un débutant, 10 % petite mise de départ.
Une aide dont le score était 0 (fermée, sans texte, sans gain) reste à 0."""
import json, math, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'data/aides.json'
a = json.load(open(p))
def sc(x):
    s = x['synthese']
    if not s.get('score_global'): return 0
    g = ((s.get('gain_min') or 0) + (s.get('gain_max') or 0)) / 2 * (s.get('volume_mois') or 0)
    D = (5 - (s.get('difficulte') or 5)) / 4
    I = max(0, 1 - math.log10(1 + (s.get('invest_max') or 0)) / math.log10(20001))
    C = ((x.get('opportunite') or {}).get('accessibilite') or 0) / 10
    return round(100 * (.30 * min(1, g / 10000) + .20 * (s.get('automatisation') or 0) / 10 + .15 * (s.get('habilitation') or 0) / 10 + .10 * C + .15 * D + .10 * I))
for x in a: x['synthese']['score_global'] = sc(x)
for i, x in enumerate(sorted(a, key=lambda x: -x['synthese']['score_global'])): x['synthese']['rang'] = i + 1
json.dump(a, open(p, 'w'), ensure_ascii=False, indent=1)
