// Applique le thème choisi avant l'affichage (évite un flash de couleur).
try { const t = localStorage.getItem('aides:theme'); if (t) document.documentElement.dataset.theme = JSON.parse(t); } catch (e) {}
