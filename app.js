'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TITRE = document.title;

/* ---------- Données : l'appareil d'abord, GitHub ensuite ---------- */

let donnees = arbreVide(), choisi = null, version = 0;
const passe = [];
let sync = JSON.parse(localStorage.getItem('sync') || 'null'); // { depot, jeton, sha, sale }
const garderSync = () => localStorage.setItem('sync', JSON.stringify(sync));

function chargerLocal() {
  const brut = localStorage.getItem('arbre');
  if (brut) donnees = lireArbre(JSON.parse(brut));
}

function remplacer(d, { local = true } = {}) {
  localStorage.setItem('arbre', JSON.stringify(d)); // en premier : si l'enregistrement échoue, rien ne change à l'écran
  passe.push(donnees);
  donnees = d;
  if (!personne(d, choisi)) choisi = null;
  if (local) { version++; if (sync) { sync.sale = true; garderSync(); planifierSync(); } }
  dessiner();
}

// Travaille sur une copie : un lien refusé ne laisse aucune trace.
function modifier(fn) {
  const d = structuredClone(donnees);
  fn(d);
  remplacer(d);
}

function etat(texte, erreur = false) { $('#etat').textContent = texte; $('#etat').classList.toggle('erreur', erreur); }

/* ---------- Dessin ---------- */

const COULEURS = { foyer: '#D6C6A8', p0: '#A3B18A', p1: '#B08D75', p2: '#C9AE74', p3: '#C9A79C', conjoint: '#4F5D50', autre: '#EAE1D0', isole: '#FBF7EF' };
const F_NOM = "19px 'Petit Formal Script', Amiri, 'Palatino Linotype', serif";
const F_TXT = "600 16px 'Cormorant Garamond', Amiri, Garamond, 'Palatino Linotype', serif";
const STYLE_SVG = `
.nom{font:${F_NOM}} .txt{font:${F_TXT}} .par{font:italic ${F_TXT}} text{fill:#2b231b;text-anchor:middle}
.conjoint text{fill:#F4EFE6} .cadre{stroke:#5d4a3a;stroke-width:1.4} .filet{fill:none;stroke:#5d4a3a;stroke-width:.8;opacity:.6}
.conjoint .filet{stroke:#F4EFE6} .trait{fill:none;stroke:#7a5f4b;stroke-width:2} .tirets{stroke-dasharray:6 5}
.titre{font:700 54px Amiri,'Sakkal Majalla','Traditional Arabic',serif;fill:#4F5D50}`;
const crayon = document.createElement('canvas').getContext('2d');

function couper(texte, police, max) {
  crayon.font = police;
  const lignes = [];
  let l = '';
  const large = s => crayon.measureText(s).width > max;
  for (let mot of texte.split(/\s+/).filter(Boolean)) {
    if (l && large(l + ' ' + mot)) { lignes.push(l); l = ''; }
    while (large(mot)) { let n = mot.length; while (n > 1 && large(mot.slice(0, n))) n--; lignes.push(mot.slice(0, n)); mot = mot.slice(n); }
    l = l ? l + ' ' + mot : mot;
  }
  return l ? [...lignes, l] : lignes;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateLisible(s) {
  const m = /^(?:(\d{1,2})[/.-])?(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m && MOIS[m[2] - 1]) return m[1] ? `le ${+m[1] === 1 ? '1er' : +m[1]} ${MOIS[m[2] - 1]} ${m[3]}` : `en ${MOIS[m[2] - 1]} ${m[3]}`;
  return /^\d{4}$/.test(s) ? 'en ' + s : s;
}

function lignesCase(p) {
  const ne = p.sexe === 'F' ? 'Née' : p.sexe === 'M' ? 'Né' : 'Né(e)';
  const l = couper(nomComplet(p), F_NOM, LARG - 44).map(t => ['nom', t, 27]);
  const info = t => couper(t, F_TXT, LARG - 30).forEach(x => l.push(['txt', x, 20]));
  if (p.naissance) info(`${ne} ${dateLisible(p.naissance)}`);
  if (p.lieuNaissance) info(`Lieu de naissance : ${p.lieuNaissance}`);
  if (p.habitat) info(`Habitat : ${p.habitat}`);
  const lien = parente(donnees, donnees.ref, p.id);
  if (lien) couper(lien, F_TXT, LARG - 30).forEach((x, i) => l.push(['par', x, i ? 20 : 25]));
  return l;
}

// Étiquette ancienne : rectangle aux coins creusés
const etiquette = (x, y, l, h, r) => `M${x + r} ${y}H${x + l - r}A${r} ${r} 0 0 0 ${x + l} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + l - r} ${y + h}H${x + r}A${r} ${r} 0 0 0 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 0 ${x + r} ${y}Z`;

function traits(pl) {
  let s = '';
  for (const { u, x, enfants: enf, yLien, yBas, yBarre, ecarte } of pl.liens) {
    const [a, b] = u.partenaires.map(id => pl.cases.get(id));
    const libre = u.statut === 'couple' ? ' tirets' : '';
    if (a && b) {
      if (ecarte) { // conjoint non voisin : le trait contourne par le bas
        const loin = Math.abs(a.x - x) < Math.abs(b.x - x) ? b : a, pres = loin === a ? b : a;
        s += `<path class="trait${libre}" d="M${pres.x} ${yLien}H${x}V${yBarre}H${loin.x}V${yLien}"/>`;
      } else s += `<path class="trait${libre}" d="M${a.x} ${a.y + a.h / 2}H${b.x}V${b.y + b.h / 2}"/>`;
    }
    if (enf.length) {
      const depart = !a ? yBarre : b && a.g === b.g ? yLien : yBas;
      s += `<path class="trait" d="M${x} ${depart}V${yBarre}"/>`;
      for (const id of enf) {
        const e = pl.cases.get(id), fils = personne(donnees, id).filiations, i = fils.findIndex(f => f.union === u.id);
        const ex = e.x + i * 14;
        s += `<path class="trait${fils[i].type === 'adoption' ? ' tirets' : ''}" d="M${x} ${yBarre}H${ex}V${e.y}"/>`;
      }
    }
    if (a && b && a.g === b.g) {
      if (u.statut === 'marie' || u.statut === 'veuf') s += `<circle cx="${x}" cy="${yLien}" r="6" fill="${u.statut === 'veuf' ? '#7a5f4b' : '#F4EFE6'}" stroke="#7a5f4b" stroke-width="2"/>`;
      if (u.statut === 'separe') s += `<path class="trait" d="M${x - 4} ${yLien + 9}L${x + 4} ${yLien - 9}"/>`;
      if (u.statut === 'divorce') s += `<path class="trait" d="M${x - 8} ${yLien + 9}L${x} ${yLien - 9}M${x} ${yLien + 9}L${x + 8} ${yLien - 9}"/>`;
    }
  }
  return s;
}

let plan = null;

// Couleur de chaque case et légende, selon la vue choisie sur cet appareil.
const parGeneration = () => localStorage.getItem('couleurs') === 'generation';
const ANCETRES = ['foyer', 'p0', 'p1', 'conjoint', 'p2', 'p3'], DESCENDANTS = ['foyer', 'autre', 'p3', 'p2', 'p0', 'p1', 'conjoint'];
function nomGeneration(n) {
  if (n === 0) return 'Génération de ' + nomComplet(personne(donnees, donnees.ref));
  if (n === -1) return 'Parents, oncles et tantes';
  if (n === 1) return 'Enfants, neveux et nièces';
  const t = 'arrière-'.repeat(Math.abs(n) - 2) + (n < 0 ? 'grands-parents' : 'petits-enfants');
  return t[0].toUpperCase() + t.slice(1);
}
function coloration() {
  if (!donnees.ref) return { teintes: new Map(), legende: [] };
  if (parGeneration()) {
    const lies = new Set(composantes(donnees).find(c => c.includes(donnees.ref))), g0 = plan.cases.get(donnees.ref).g;
    const ecart = id => plan.cases.get(id).g - g0, teinte = n => (n > 0 ? DESCENDANTS[n % 7] : ANCETRES[-n % 6]);
    const legende = [...new Set([...lies].map(ecart))].sort((a, b) => a - b).map(n => [teinte(n), nomGeneration(n)]);
    if (lies.size < donnees.personnes.length) legende.push(['isole', 'Sans lien']);
    return { teintes: new Map(donnees.personnes.map(p => [p.id, lies.has(p.id) ? teinte(ecart(p.id)) : 'isole'])), legende };
  }
  const teintes = branches(donnees), presentes = new Set(teintes.values()), nom = id => nomComplet(personne(donnees, id));
  const noms = { foyer: 'Foyer de ' + nom(donnees.ref), conjoint: 'Belle-famille', autre: 'Sans lien' };
  parents(donnees, donnees.ref).forEach((id, i) => { noms['p' + i] = 'Branche de ' + nom(id); });
  return { teintes, legende: Object.keys(COULEURS).filter(b => presentes.has(b) && noms[b]).map(b => [b, noms[b]]) };
}

function contenu(interactif) {
  const { teintes } = coloration();
  let s = `<style>${STYLE_SVG}</style>${traits(plan)}`;
  for (const p of donnees.personnes) {
    const c = plan.cases.get(p.id), b = teintes.get(p.id), x = c.x - LARG / 2, lignes = plan.lignes.get(p.id);
    const total = lignes.reduce((n, l) => n + l[2], 0);
    let y = c.y + (c.h - total) / 2 - 6;
    const sel = interactif && p.id === choisi;
    s += `<g class="${b}"${interactif ? ` data-id="${esc(p.id)}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="${esc(nomComplet(p) + ', ' + parente(donnees, donnees.ref, p.id))}" style="cursor:pointer"` : ''}>`
      + (sel ? `<path d="${etiquette(x - 6, c.y - 6, LARG + 12, c.h + 12, 12)}" fill="#F4EFE6" stroke="#4F5D50" stroke-width="3"/>` : '')
      + `<path class="cadre" d="${etiquette(x, c.y, LARG, c.h, 10)}" fill="${COULEURS[b]}"/><path class="filet" d="${etiquette(x + 5, c.y + 5, LARG - 10, c.h - 10, 10)}"/>`
      + (p.sexe ? `<text class="txt" x="${x + LARG - 20}" y="${c.y + 28}">${p.sexe === 'M' ? '♂' : '♀'}\uFE0E</text>` : '')
      + lignes.map(([cl, t, h]) => `<text class="${cl}" x="${c.x}" y="${y += h}">${esc(t)}</text>`).join('') + '</g>';
  }
  if (interactif && choisi) {
    const c = plan.cases.get(choisi), m = c.y + c.h / 2, d = LARG / 2 + 10;
    for (const [sens, x, y, nom] of [['dessus', c.x, c.y - 10, 'au-dessus (parent)'], ['dessous', c.x, c.y + c.h + 10, 'en dessous (enfant)'], ['cote', c.x - d, m, 'à côté'], ['cote', c.x + d, m, 'à côté']])
      s += `<g data-ajout="${sens}" tabindex="0" role="button" aria-label="Ajouter ${nom}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="24" fill="transparent"/><circle cx="${x}" cy="${y}" r="17" fill="#4F5D50" stroke="#F4EFE6" stroke-width="2"/><path d="M${x - 8} ${y}h16M${x} ${y - 8}v16" stroke="#F4EFE6" stroke-width="2.5"/></g>`;
  }
  return s;
}

function dessiner() {
  const lignes = new Map(donnees.personnes.map(p => [p.id, lignesCase(p)]));
  plan = placer(donnees, id => Math.max(84, lignes.get(id).reduce((n, l) => n + l[2], 0) + 30));
  plan.lignes = lignes;
  peindre();
}

function peindre() {
  const focus = $('#toile').contains(document.activeElement);
  $('#toile').innerHTML = `<g id="vue">${contenu(true)}</g>`;
  if (focus && choisi) $(`#toile [data-id="${CSS.escape(choisi)}"]`)?.focus({ preventScroll: true });
  cadrer();
  $('#vide').hidden = donnees.personnes.length > 0;
  $('#barre').hidden = !choisi;
  if (choisi) $('#barre strong').textContent = nomComplet(personne(donnees, choisi));
  $('#legende').innerHTML = coloration().legende.map(([b, nom]) => `<li><i style="background:${COULEURS[b]}"></i>${esc(nom)}</li>`).join('');
  $('[data-action=couleurs]').textContent = parGeneration() ? 'Colorer par branche' : 'Colorer par génération';
}

/* ---------- Déplacement et zoom ---------- */

const vue = { x: 0, y: 0, k: 1 };
const cadrer = () => $('#vue')?.setAttribute('transform', `translate(${vue.x} ${vue.y}) scale(${vue.k})`);

function zoomer(f, cx, cy) {
  const r = $('#toile').getBoundingClientRect();
  cx = (cx ?? r.left + r.width / 2) - r.left; cy = (cy ?? r.top + r.height / 2) - r.top;
  const k = Math.min(3, Math.max(0.04, vue.k * f));
  vue.x = cx - (cx - vue.x) * k / vue.k; vue.y = cy - (cy - vue.y) * k / vue.k; vue.k = k;
  cadrer();
}
function ajuster() {
  const r = $('#toile').getBoundingClientRect();
  vue.k = Math.min(1.1, (r.width - 40) / plan.larg, (r.height - 60) / plan.haut);
  vue.x = (r.width - plan.larg * vue.k) / 2; vue.y = (r.height - plan.haut * vue.k) / 2;
  cadrer();
}
function centrer(id) {
  const r = $('#toile').getBoundingClientRect(), c = plan.cases.get(id);
  if (vue.k < 0.6) vue.k = 0.9;
  vue.x = r.width / 2 - c.x * vue.k; vue.y = r.height * 0.42 - (c.y + c.h / 2) * vue.k;
  cadrer();
}
function choisir(id) {
  choisi = id;
  peindre();
  if (id) centrer(id);
}

{
  const t = $('#toile'), doigts = new Map();
  let bouge = false, total = 0;
  t.addEventListener('pointerdown', e => { if (!doigts.size) { bouge = false; total = 0; } doigts.set(e.pointerId, e); });
  t.addEventListener('pointermove', e => {
    const avant = doigts.get(e.pointerId);
    if (!avant) return;
    const dx = e.clientX - avant.clientX, dy = e.clientY - avant.clientY;
    total += Math.hypot(dx, dy);
    if (!bouge && total < 6 && doigts.size < 2) { doigts.set(e.pointerId, e); vue.x += dx; vue.y += dy; return; }
    if (!bouge) { bouge = true; t.classList.add('glisse'); }
    t.setPointerCapture(e.pointerId);
    const autre = [...doigts.values()].find(o => o.pointerId !== e.pointerId);
    if (autre) {
      const d = o => Math.hypot(o.clientX - autre.clientX, o.clientY - autre.clientY);
      vue.x += dx / 2; vue.y += dy / 2;
      zoomer(d(e) / Math.max(1, d(avant)), (e.clientX + autre.clientX) / 2, (e.clientY + autre.clientY) / 2);
    } else { vue.x += dx; vue.y += dy; cadrer(); }
    doigts.set(e.pointerId, e);
  });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) t.addEventListener(n, e => { doigts.delete(e.pointerId); t.classList.remove('glisse'); });
  t.addEventListener('wheel', e => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX, e.clientY); }, { passive: false });
  const activer = cible => {
    const ajout = cible.closest('[data-ajout]'), c = cible.closest('[data-id]');
    if (ajout) ouvrirAjout(ajout.dataset.ajout, choisi); else choisir(c ? c.dataset.id : null);
  };
  t.addEventListener('click', e => { if (!bouge) activer(e.target); });
  t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activer(e.target); } });
}

/* ---------- Formulaires ---------- */

const options = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const TYPES = [['bio', 'Biologique'], ['adoption', 'Adoption']];
const identite = (p = {}) => `<div class="champs" id="identite">
  <label>Prénom<input name="prenom" value="${esc(p.prenom || '')}" autocomplete="off"></label>
  <label>Nom<input name="nom" value="${esc(p.nom || '')}" autocomplete="off"></label>
  <label>Sexe<select name="sexe">${options([['', 'Non précisé'], ['F', 'Femme'], ['M', 'Homme']], p.sexe || '')}</select></label>
  <label>Date de naissance<input name="naissance" value="${esc(p.naissance || '')}" placeholder="12/03/1950 ou 1950" autocomplete="off"></label>
  <label>Lieu de naissance<input name="lieuNaissance" value="${esc(p.lieuNaissance || '')}" autocomplete="off"></label>
  <label>Lieu d'habitat<input name="habitat" value="${esc(p.habitat || '')}" autocomplete="off"></label></div>`;
const lireIdentite = f => Object.fromEntries(CHAMPS.map(c => [c, f.elements[c].value.trim()]));

// valider(form) : une exception s'affiche dans la fenêtre, qui reste ouverte.
function ouvrir(dlg, html, bouton, valider) {
  const f = dlg.querySelector('form');
  f.innerHTML = `${html}<p class="erreur" role="alert"></p><div class="actions"><button type="button" data-fermer>Annuler</button><button class="principal">${bouton}</button></div>`;
  f.querySelector('[data-fermer]').onclick = () => dlg.close();
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('.actions .principal');
    b.disabled = true;
    try { await valider(f); dlg.close(); } catch (err) { f.querySelector('.erreur[role]').textContent = err.message; } finally { b.disabled = false; }
  };
  dlg.showModal();
  return f;
}
const demander = (titre, texte, bouton, fn) => ouvrir($('#boite'), `<h2>${esc(titre)}</h2><p>${esc(texte)}</p>`, bouton, fn);

function ouvrirAjout(sens, id) {
  const p = personne(donnees, id), nom = nomComplet(p);
  const paire = conjoints(donnees, id), seule = unionsDe(donnees, id).find(u => u.partenaires.length === 1);
  const pars = parents(donnees, id);
  const filiation = `<label>Lien<select name="type">${options(TYPES, 'bio')}</select></label>`;
  const titres = { dessus: 'Parent de ', dessous: 'Enfant de ', cote: 'À côté de ' };
  let html = `<h2>${titres[sens]}${esc(nom)}</h2><div class="champs">`;
  if (sens === 'cote') html += `<fieldset class="choix"><label><input type="radio" name="cote" value="conjoint" checked>Conjoint</label><label><input type="radio" name="cote" value="fratrie">Frère ou sœur</label></fieldset>
    <label data-si="conjoint">Situation<select name="statut">${options(Object.entries(STATUTS), 'marie')}</select></label>
    ${seule ? `<label class="case large" data-si="conjoint"><input type="checkbox" name="aussi" checked>Aussi parent de ${esc(enfants(donnees, seule.id).map(nomComplet).join(', '))}</label>` : ''}
    <label data-si="fratrie">Parents en commun<select name="commun">${options([['', 'Les mêmes parents'], ...pars.map(x => [x, `Seulement ${nomComplet(personne(donnees, x))} (demi)`])], '')}</select></label>
    <div data-si="fratrie">${filiation}</div>`;
  if (sens === 'dessous') html += `<label>Autre parent<select name="union">${options([...paire.map(c => [c.union.id, nomComplet(personne(donnees, c.id))]), ['', 'Non renseigné']], paire[0]?.union.id ?? '')}</select></label>`;
  if (sens !== 'cote') html += filiation;
  html += `<label class="large">Personne<select name="qui">${options([['', 'Nouvelle personne'], ...donnees.personnes.filter(x => x.id !== id).map(x => [x.id, 'Déjà dans l’arbre : ' + nomComplet(x) + (x.naissance ? ` (${x.naissance})` : '')])], '')}</select></label></div><br>${identite()}`;

  const f = ouvrir($('#fiche'), html, 'Ajouter', f => {
    const v = n => f.elements[n]?.value;
    let autre = v('qui');
    modifier(d => {
      if (!autre) { autre = nouvelId(); d.personnes.push({ id: autre, ...lireIdentite(f), filiations: [] }); }
      if (sens === 'dessus') ajouterParent(d, id, autre, v('type'));
      else if (sens === 'dessous') ajouterEnfant(d, id, autre, v('union') || null, v('type'));
      else if (v('cote') === 'conjoint') ajouterConjoint(d, id, autre, v('statut'), f.elements.aussi?.checked ? seule.id : null);
      else ajouterFratrie(d, id, autre, v('commun') || null, v('type'));
    });
    choisir(autre);
  });
  const maj = () => {
    f.querySelector('#identite').hidden = !!f.elements.qui.value;
    f.querySelectorAll('[data-si]').forEach(e => { e.hidden = e.dataset.si !== f.elements.cote.value; });
  };
  f.onchange = maj; maj();
  f.elements.prenom.focus();
}

function ouvrirPremiere() {
  ouvrir($('#fiche'), `<h2>Première personne</h2>${identite()}`, 'Ajouter', f => {
    const id = nouvelId();
    modifier(d => { d.personnes.push({ id, ...lireIdentite(f), filiations: [] }); d.ref = id; });
    choisir(id);
  });
}

function ouvrirModification(id) {
  const t = structuredClone(donnees), p = personne(t, id), nom = x => esc(nomComplet(personne(t, x)));
  const liens = () => {
    const c = conjoints(t, id), l = p.filiations;
    return (l.length ? '<h3>Parents</h3>' : '') + l.map((x, i) => `<div class="lien"><label>${union(t, x.union).partenaires.map(nom).join(' et ') || 'Parents non renseignés'}<select data-filiation="${i}">${options(TYPES, x.type)}</select></label><button type="button" data-retirer-filiation="${i}">Retirer</button></div>`).join('')
      + (c.length ? '<h3>Conjoints</h3>' : '') + c.map(x => `<div class="lien"><label>${nom(x.id)}<select data-union="${esc(x.union.id)}">${options(Object.entries(STATUTS), x.union.statut)}</select></label><button type="button" data-retirer-union="${esc(x.union.id)}">Retirer</button></div>`).join('');
  };
  const f = ouvrir($('#fiche'), `<h2>${esc(nomComplet(p))}</h2>${identite(p)}<div id="liens">${liens()}</div>`, 'Enregistrer', f => {
    Object.assign(p, lireIdentite(f));
    finaliser(t);
    remplacer(t);
  });
  f.onchange = e => {
    const s = e.target.dataset;
    if (s.filiation) p.filiations[s.filiation].type = e.target.value;
    if (s.union) union(t, s.union).statut = e.target.value;
  };
  f.querySelector('#liens').onclick = e => {
    const s = e.target.dataset;
    if (s.retirerFiliation) p.filiations.splice(+s.retirerFiliation, 1);
    else if (s.retirerUnion) {
      const u = union(t, s.retirerUnion), e2 = enfants(t, u.id).map(nomComplet).join(', ');
      if (e2 && !confirm(`${nomComplet(p)} ne sera plus parent de : ${e2}. Continuer ?`)) return;
      u.partenaires = u.partenaires.filter(x => x !== id);
    } else return;
    f.querySelector('#liens').innerHTML = liens();
  };
}

/* ---------- Impression, image, fichiers ---------- */

function svgComplet(police = '') {
  const m = 50, haut = 130, l = Math.max(plan.larg, 420) + 2 * m, h = plan.haut + haut + m;
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"><style>${police}</style><rect width="${l}" height="${h}" fill="#F4EFE6"/>`
    + `<g transform="translate(${(l - plan.larg) / 2} ${haut})">${contenu(false)}</g><text class="titre" x="${l / 2}" y="82">${esc(TITRE)}</text></svg>`;
  return { s, l, h };
}

function imprimer(grand) {
  const { s, l, h } = svgComplet(), k = Math.min(1, 19000 / Math.max(l, h)); // 19 000 px : taille maximale d'une page PDF
  const taille = grand ? `${Math.ceil(l * k)}px ${Math.ceil(h * k)}px` : l > h ? 'landscape' : 'portrait';
  $('#impression').innerHTML = `<style>@page{size:${taille};margin:${grand ? 0 : '8mm'}}</style>${s}`;
  print();
}

function telecharger(blob, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const enDataUrl = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });

// Une image SVG n'a pas accès aux polices de la page : on les y intègre. Hors ligne, polices du système.
async function policesIntegrees() {
  try {
    let css = await (await fetch($('link[href*="googleapis"]').href)).text();
    const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]))];
    const data = await Promise.all(urls.map(async u => enDataUrl(await (await fetch(u)).blob())));
    urls.forEach((u, i) => { css = css.replaceAll(u, data[i]); });
    return css;
  } catch { return ''; }
}

async function enregistrerImage() {
  etat('Préparation de l’image…');
  const { s, l, h } = svgComplet(await policesIntegrees());
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
  await img.decode();
  const k = Math.min(2, 16000 / l, 16000 / h, Math.sqrt(6e7 / (l * h))); // limites des navigateurs
  const c = Object.assign(document.createElement('canvas'), { width: Math.floor(l * k), height: Math.floor(h * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('L’arbre est trop grand pour une image. Utilise le PDF grand format.');
  telecharger(blob, 'arbre.png');
  etat('Image enregistrée.');
}

$('#fichier').onchange = async e => {
  const fichier = e.target.files[0];
  e.target.value = '';
  if (!fichier) return;
  try {
    const d = lireArbre(JSON.parse(await fichier.text()));
    demander('Restaurer cette sauvegarde ?', `Elle contient ${d.personnes.length} personne(s) et remplacera l'arbre affiché.`, 'Restaurer', () => { remplacer(d); ajuster(); });
  } catch (err) { etat(err instanceof SyntaxError ? "Ce fichier n'est pas une sauvegarde lisible." : err.message, true); }
};

/* ---------- GitHub : arbre.json dans un dépôt privé ---------- */

async function api(cfg, chemin, opt = {}) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${cfg.depot}${chemin}`, { ...opt, cache: 'no-store', headers: { Authorization: `Bearer ${cfg.jeton}`, Accept: 'application/vnd.github+json' } });
  } catch { throw new Error('Hors ligne : tes modifications sont gardées sur cet appareil.'); }
  if (r.status === 401) throw new Error('GitHub refuse la clé : elle est fausse ou expirée.');
  if (r.status === 403) throw new Error('GitHub refuse l’accès : la clé doit avoir le droit « Contents : Read and write ».');
  if (!r.ok && ![404, 409, 422].includes(r.status)) throw new Error(`GitHub ne répond pas correctement (${r.status}).`);
  return { code: r.status, corps: await r.json() };
}
const enBase64 = t => { let s = ''; for (const o of new TextEncoder().encode(t)) s += String.fromCharCode(o); return btoa(s); };
const deBase64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));

let minuterie, enCours = false, encore = false;
function planifierSync(ms = 2000) { clearTimeout(minuterie); minuterie = setTimeout(synchroniser, ms); }

async function synchroniser() {
  if (!sync) return;
  if (enCours) { encore = true; return; }
  if ($('dialog[open]')) return planifierSync(); // jamais de remplacement pendant une saisie
  enCours = true;
  const cfg = sync;
  try {
    etat('Synchronisation…');
    const { code, corps } = await api(cfg, '/contents/arbre.json');
    if (sync !== cfg) return;
    const distant = code === 200 ? corps : null;
    if (distant && distant.sha !== sync.sha) {
      const d = lireArbre(JSON.parse(deBase64(distant.content)));
      if ($('dialog[open]')) return planifierSync();
      if ((sync.sale || !sync.sha) && donnees.personnes.length && JSON.stringify(d) !== JSON.stringify(donnees)) return conflit(d, distant.sha);
      adopter(d, distant.sha);
    } else if (sync.sale || !distant) {
      const v = version;
      const r = await api(cfg, '/contents/arbre.json', { method: 'PUT', body: JSON.stringify({ message: 'Mise à jour de l’arbre', content: enBase64(JSON.stringify(donnees, null, 1)), sha: distant?.sha }) });
      if (sync !== cfg) return;
      if (r.code === 409 || r.code === 422) { encore = true; return; }
      if (r.code === 404) throw new Error('Dépôt introuvable, ou clé sans droit d’écriture.');
      sync.sha = r.corps.content.sha;
      sync.sale = v !== version;
      if (sync.sale) encore = true;
      garderSync();
    }
    etat('Synchronisé avec GitHub.');
  } catch (e) { etat(e.message, true); } finally {
    enCours = false;
    if (encore) { encore = false; planifierSync(); }
  }
}
function adopter(d, sha) {
  const vide = !donnees.personnes.length;
  if (JSON.stringify(d) !== JSON.stringify(donnees)) remplacer(d, { local: false });
  Object.assign(sync, { sha, sale: false }); garderSync();
  if (vide && d.personnes.length) ajuster();
}
function conflit(d, sha) {
  etat('Deux versions différentes : un choix est nécessaire.', true);
  const f = ouvrir($('#boite'), `<h2>Deux versions de l'arbre</h2><p>L'arbre a changé sur GitHub depuis un autre appareil, et aussi ici. Laquelle garder ?</p>
    <fieldset class="choix"><label><input type="radio" name="garde" value="ici" checked>Celle de cet appareil (${donnees.personnes.length} personnes)</label><label><input type="radio" name="garde" value="github">Celle de GitHub (${d.personnes.length} personnes)</label></fieldset>
    <p class="aide">L'autre version reste récupérable : dans l'historique du dépôt GitHub, ou avec « Annuler la dernière modification ».</p>`, 'Garder cette version', () => {
    if (f.elements.garde.value === 'github') adopter(d, sha);
    else { Object.assign(sync, { sha, sale: true }); garderSync(); }
    planifierSync(100);
  });
}

function ouvrirGithub() {
  const f = ouvrir($('#boite'), `<h2>Synchroniser avec GitHub</h2>
    <p>Tes données vont dans un dépôt <strong>privé</strong>, que toi seul peux voir.</p>
    <ol><li><a href="https://github.com/new" target="_blank" rel="noopener">Crée un dépôt</a> nommé par exemple <em>arbre-donnees</em>, en choisissant <strong>Private</strong>.</li>
    <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crée une clé d'accès</a> : « Only select repositories » avec ce seul dépôt, puis « Contents : Read and write ».</li>
    <li>Recopie les deux ici. Fais-le une fois sur chaque appareil.</li></ol>
    <div class="champs"><label class="large">Dépôt<input name="depot" required pattern="[\\w.\\-]+/[\\w.\\-]+" placeholder="ton-compte/arbre-donnees" value="${esc(sync?.depot || '')}" autocomplete="off"></label>
    <label class="large">Clé d'accès<input name="jeton" type="password" required value="${esc(sync?.jeton || '')}" autocomplete="off"></label></div>
    ${sync ? '<br><button type="button" id="deconnecter">Arrêter la synchronisation sur cet appareil</button>' : ''}`, 'Connecter', async f => {
    const cfg = { depot: f.elements.depot.value.trim(), jeton: f.elements.jeton.value.trim() };
    const { code, corps } = await api(cfg, '');
    if (code !== 200) throw new Error('Dépôt introuvable : vérifie son nom et que la clé y donne accès.');
    if (!corps.private) throw new Error('Ce dépôt est public : tout le monde verrait ta famille. Choisis un dépôt privé.');
    sync = sync?.depot === cfg.depot ? { ...sync, ...cfg } : { ...cfg, sha: null, sale: false };
    garderSync(); planifierSync(100);
  });
  f.querySelector('#deconnecter')?.addEventListener('click', () => { sync = null; localStorage.removeItem('sync'); $('#boite').close(); etat('Synchronisation arrêtée sur cet appareil.'); });
}

/* ---------- Commandes ---------- */

const ACTIONS = {
  premiere: ouvrirPremiere,
  annuler() {
    if (!passe.length) return etat('Rien à annuler.');
    remplacer(passe.pop()); passe.pop(); // remplacer() vient d'empiler l'état annulé
    etat('Modification annulée.');
  },
  couleurs() { localStorage.setItem('couleurs', parGeneration() ? 'branche' : 'generation'); peindre(); },
  imprimer: () => imprimer(false),
  pdf: () => imprimer(true),
  image: () => enregistrerImage().catch(e => etat(e.message, true)),
  github: ouvrirGithub,
  exporter: () => telecharger(new Blob([JSON.stringify(donnees, null, 1)], { type: 'application/json' }), `arbre-${new Date().toLocaleDateString('sv')}.json`),
  importer: () => $('#fichier').click(),
  'zoom-plus': () => zoomer(1.25),
  'zoom-moins': () => zoomer(0.8),
  ajuster,
  modifier: () => ouvrirModification(choisi),
  reference: () => { modifier(d => { d.ref = choisi; }); centrer(choisi); },
  supprimer: () => demander(`Supprimer ${nomComplet(personne(donnees, choisi))} ?`, 'La case et ses liens seront retirés. Les autres personnes restent dans l’arbre.', 'Supprimer', () => modifier(d => supprimerPersonne(d, choisi))),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  $('#menu').hidePopover();
  try { ACTIONS[b.dataset.action](); } catch (err) { etat(err.message, true); }
});
addEventListener('storage', e => { // l'autre onglet a modifié l'arbre
  if (e.key === 'arbre') { chargerLocal(); if (!personne(donnees, choisi)) choisi = null; dessiner(); }
  if (e.key === 'sync') sync = JSON.parse(e.newValue || 'null');
});
addEventListener('online', () => planifierSync(100));
document.addEventListener('visibilitychange', () => planifierSync(0));
document.fonts.addEventListener('loadingdone', dessiner); // les largeurs de texte changent avec les polices

try { chargerLocal(); } catch (e) {
  localStorage.setItem('arbre-illisible', localStorage.getItem('arbre')); // sinon la prochaine modification l'écraserait
  etat('Données locales illisibles : ' + e.message, true);
}
dessiner(); ajuster();
synchroniser();
