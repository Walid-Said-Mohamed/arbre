'use strict';
// Logique de l'arbre, sans interface : liens, parenté, branches, placement. Testée par test.js.
//
// personne : { id, prenom, nom, sexe:'M'|'F'|'', naissance, lieuNaissance, habitat, filiations:[{union, type:'bio'|'adoption'}] }
// union    : { id, partenaires:[0 à 2 ids], statut }   0 partenaire = fratrie dont les parents ne sont pas encore saisis

const STATUTS = { marie: 'Mariés', couple: 'En couple', separe: 'Séparés', divorce: 'Divorcés', veuf: 'Veuvage' };
const CHAMPS = ['prenom', 'nom', 'sexe', 'naissance', 'lieuNaissance', 'habitat'];

const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const arbreVide = () => ({ v: 1, ref: null, personnes: [], unions: [] });

const personne = (d, id) => d.personnes.find(p => p.id === id);
const union = (d, id) => d.unions.find(u => u.id === id);
const enfants = (d, uid) => d.personnes.filter(p => p.filiations.some(f => f.union === uid));
const unionsDe = (d, id) => d.unions.filter(u => u.partenaires.includes(id));
const parents = (d, id) => [...new Set(personne(d, id).filiations.flatMap(f => union(d, f.union).partenaires))];
const conjoints = (d, id) => unionsDe(d, id).flatMap(u => u.partenaires.filter(x => x !== id).map(x => ({ id: x, union: u })));
const nomComplet = p => [p.prenom, p.nom].filter(Boolean).join(' ') || 'Sans nom';

/* ---------- Liens ---------- */

function creerUnion(d, partenaires, statut = 'marie') {
  const u = { id: nouvelId(), partenaires, statut };
  d.unions.push(u);
  return u;
}

function lierFiliation(d, enfantId, uid, type) {
  const p = personne(d, enfantId);
  if (p.filiations.some(f => f.union === uid)) throw new Error('Ce lien existe déjà.');
  p.filiations.push({ union: uid, type });
}

function ajouterParent(d, enfantId, parentId, type = 'bio') {
  if (parents(d, enfantId).includes(parentId)) throw new Error('Cette personne est déjà son parent.');
  const libre = personne(d, enfantId).filiations.find(f => f.type === type && union(d, f.union).partenaires.length < 2);
  if (libre) union(d, libre.union).partenaires.push(parentId);
  else lierFiliation(d, enfantId, creerUnion(d, [parentId]).id, type);
  finaliser(d);
}

// uid : union choisie, ou null pour « autre parent non renseigné »
function ajouterEnfant(d, parentId, enfantId, uid = null, type = 'bio') {
  const u = uid ? union(d, uid) : unionsDe(d, parentId).find(x => x.partenaires.length === 1) || creerUnion(d, [parentId]);
  lierFiliation(d, enfantId, u.id, type);
  finaliser(d);
}

// uidSeule : union à un seul parent que le conjoint vient compléter (il devient parent des mêmes enfants)
function ajouterConjoint(d, id, conjointId, statut = 'marie', uidSeule = null) {
  if (id === conjointId) throw new Error('Une personne ne peut pas être son propre conjoint.');
  if (conjoints(d, id).some(c => c.id === conjointId)) throw new Error('Ces deux personnes sont déjà liées.');
  if (uidSeule) Object.assign(union(d, uidSeule), { partenaires: [id, conjointId], statut });
  else creerUnion(d, [id, conjointId], statut);
  finaliser(d);
}

// parentCommun : id du seul parent partagé pour un demi-frère ou une demi-sœur, sinon null
function ajouterFratrie(d, id, autreId, parentCommun = null, type = 'bio') {
  if (id === autreId) throw new Error('Une personne ne peut pas être son propre frère ou sa propre sœur.');
  if (parentCommun) lierFiliation(d, autreId, creerUnion(d, [parentCommun]).id, type);
  else {
    if (!personne(d, id).filiations.length && personne(d, autreId).filiations.length) [id, autreId] = [autreId, id];
    const p = personne(d, id);
    if (!p.filiations.length) lierFiliation(d, id, creerUnion(d, []).id, 'bio');
    lierFiliation(d, autreId, p.filiations[0].union, type);
  }
  finaliser(d);
}

function supprimerPersonne(d, id) {
  d.personnes = d.personnes.filter(p => p.id !== id);
  for (const u of d.unions) u.partenaires = u.partenaires.filter(x => x !== id);
  if (d.ref === id) d.ref = d.personnes[0]?.id ?? null;
  finaliser(d);
}

// Fusionne les couples en double, retire les unions vides et refuse les liens impossibles.
function finaliser(d) {
  const couples = new Map();
  for (const u of [...d.unions]) {
    if (u.partenaires.length < 2) continue;
    const cle = [...u.partenaires].sort().join('|'), garde = couples.get(cle);
    if (!garde) { couples.set(cle, u); continue; }
    for (const e of enfants(d, u.id)) {
      const f = e.filiations.find(x => x.union === u.id);
      if (e.filiations.some(x => x.union === garde.id)) e.filiations = e.filiations.filter(x => x !== f);
      else f.union = garde.id;
    }
    d.unions = d.unions.filter(x => x !== u);
  }
  d.unions = d.unions.filter(u => u.partenaires.length + enfants(d, u.id).length > 1);
  const ids = new Set(d.unions.map(u => u.id));
  for (const p of d.personnes) p.filiations = p.filiations.filter(f => ids.has(f.union));

  for (const p of d.personnes)
    if (p.filiations.filter(f => f.type === 'bio').length > 1)
      throw new Error(`${nomComplet(p)} a déjà ses parents biologiques. Choisis « adoption » pour en ajouter d'autres.`);
  const etat = new Map();
  const visiter = id => {
    if (etat.get(id) === 2) return;
    if (etat.get(id) === 1) throw new Error('Lien impossible : une personne deviendrait son propre ancêtre.');
    etat.set(id, 1);
    parents(d, id).forEach(visiter);
    etat.set(id, 2);
  };
  d.personnes.forEach(p => visiter(p.id));
}

// Contrôle un fichier importé ou reçu de GitHub avant de remplacer quoi que ce soit.
function lireArbre(brut) {
  if (!brut || !Array.isArray(brut.personnes) || !Array.isArray(brut.unions)) throw new Error("Ce fichier n'est pas un arbre valide.");
  const d = arbreVide(), connus = new Set(brut.personnes.map(p => String(p.id)));
  d.unions = brut.unions.map(u => ({
    id: String(u.id),
    partenaires: [...new Set((u.partenaires || []).map(String))].filter(x => connus.has(x)).slice(0, 2),
    statut: Object.hasOwn(STATUTS, u.statut) ? u.statut : 'marie',
  }));
  const uids = new Set(d.unions.map(u => u.id));
  if (connus.size !== brut.personnes.length || uids.size !== d.unions.length) throw new Error('Ce fichier contient des identifiants en double.');
  d.personnes = brut.personnes.map(p => {
    const q = { id: String(p.id) };
    for (const c of CHAMPS) q[c] = String(p[c] ?? '');
    q.filiations = (p.filiations || []).filter(f => uids.has(String(f.union)))
      .map(f => ({ union: String(f.union), type: f.type === 'adoption' ? 'adoption' : 'bio' }));
    return q;
  });
  d.ref = connus.has(String(brut.ref)) ? String(brut.ref) : d.personnes[0]?.id ?? null;
  finaliser(d);
  return d;
}

/* ---------- Parenté ---------- */

// Distances vers les ancêtres. Les unions comptent aussi, pour relier une fratrie sans parents saisis.
function ascendance(d, id) {
  const vus = new Map([[id, 0]]), file = [id];
  while (file.length) {
    const x = file.shift(), n = vus.get(x) + 1;
    for (const f of personne(d, x).filiations) {
      if (!vus.has('u:' + f.union)) vus.set('u:' + f.union, n);
      for (const p of union(d, f.union).partenaires) if (!vus.has(p)) { vus.set(p, n); file.push(p); }
    }
  }
  return vus;
}

function sang(d, a, b) {
  const A = ascendance(d, a), B = ascendance(d, b);
  let r = null;
  for (const [k, m] of A) if (B.has(k) && (!r || m + B.get(k) < r.haut + r.bas)) r = { haut: m, bas: B.get(k) };
  if (r?.haut === 1 && r.bas === 1) r.demi = ![...A].some(([k, m]) => m === 1 && k.startsWith('u:') && B.get(k) === 1);
  if (r && r.haut + r.bas === 1) {
    const [enfant, parent] = r.bas ? [b, a] : [a, b];
    r.adopte = !personne(d, enfant).filiations.some(f => f.type === 'bio' && union(d, f.union).partenaires.includes(parent));
  }
  return r;
}

function nomSang({ haut: h, bas: b, demi, adopte }, sexe) {
  const g = (m, f) => (sexe === 'M' ? m : sexe === 'F' ? f : `${m} / ${f}`);
  const arr = (n, m, f) => { const x = 'arrière-'.repeat(Math.max(0, n)); return g(x + m, x + f); };
  if (h === 0) return b === 1 ? g('fils', 'fille') + (adopte ? (sexe === 'F' ? ' adoptive' : ' adoptif') : '') : arr(b - 2, 'petit-fils', 'petite-fille');
  if (b === 0) return h === 1 ? g('père', 'mère') + (adopte ? (sexe === 'F' ? ' adoptive' : ' adoptif') : '') : arr(h - 2, 'grand-père', 'grand-mère');
  if (h === 1 && b === 1) return demi ? g('demi-frère', 'demi-sœur') : g('frère', 'sœur');
  if (h === 1) return b === 2 ? g('neveu', 'nièce') : arr(b - 3, 'petit-neveu', 'petite-nièce');
  if (b === 1) return h === 2 ? g('oncle', 'tante') : arr(h - 3, 'grand-oncle', 'grand-tante');
  if (h === 2 && b === 2) return g('cousin germain', 'cousine germaine');
  if (h === 2 && b === 3) return g('petit-cousin', 'petite-cousine');
  if (h === 3 && b === 2) return g('cousin germain', 'cousine germaine') + " d'un parent";
  if (h === 3 && b === 3) return g('cousin issu', 'cousine issue') + ' de germain';
  return g('cousin éloigné', 'cousine éloignée');
}

function parente(d, refId, id) {
  if (refId === id) return 'point de départ';
  const s = sang(d, refId, id), sexe = personne(d, id).sexe;
  const g = (m, f) => (sexe === 'M' ? m : sexe === 'F' ? f : `${m} / ${f}`);
  if (s) return nomSang(s, sexe);
  const c = conjoints(d, refId).find(x => x.id === id);
  if (c) {
    if (c.union.statut === 'divorce') return g('ex-mari', 'ex-femme');
    if (c.union.statut === 'couple') return g('compagnon', 'compagne');
    return g('mari', 'femme') + (c.union.statut === 'separe' ? (sexe === 'M' ? ' (séparé)' : ' (séparée)') : '');
  }
  const proche = l => l.filter(x => x.s).sort((x, y) => x.s.haut + x.s.bas - y.s.haut - y.s.bas)[0]?.s;
  const via = proche(conjoints(d, id).map(x => ({ s: sang(d, refId, x.id) })));
  if (via) {
    if (via.haut === 0 && via.bas === 1) return g('gendre', 'belle-fille');
    if (via.haut === 1 && via.bas === 0) return g('beau-père', 'belle-mère');
    if (via.haut === 1 && via.bas === 1) return g('beau-frère', 'belle-sœur');
    return nomSang(via, sexe) + ' par alliance';
  }
  const parConjoint = proche(conjoints(d, refId).map(x => ({ s: sang(d, x.id, id) })));
  if (parConjoint) {
    const { haut, bas } = parConjoint;
    if (haut === 1 && bas === 0) return g('beau-père', 'belle-mère');
    if (haut === 1 && bas === 1) return g('beau-frère', 'belle-sœur');
    if (haut === 0 && bas === 1) return g('beau-fils', 'belle-fille');
    return nomSang(parConjoint, sexe) + ' par alliance';
  }
  return '';
}

/* ---------- Branches (couleurs) ---------- */

// Map id → 'foyer' | 'p0'…'p3' (un par parent) | 'conjoint' | 'autre'
function branches(d) {
  const r = new Map();
  if (!d.ref) return r;
  const poser = (id, b) => { if (!r.has(id)) r.set(id, b); };
  const descendre = (id, b, vus = new Set()) => {
    if (vus.has(id)) return;
    vus.add(id); poser(id, b);
    for (const u of unionsDe(d, id)) for (const e of enfants(d, u.id)) descendre(e.id, b, vus);
  };
  const parSang = (id, b) => { const vus = new Set(); for (const a of ascendance(d, id).keys()) if (!a.startsWith('u:')) descendre(a, b, vus); };
  descendre(d.ref, 'foyer');
  for (const f of personne(d, d.ref).filiations) for (const e of enfants(d, f.union)) descendre(e.id, 'foyer');
  parents(d, d.ref).forEach((p, i) => parSang(p, 'p' + Math.min(i, 3)));
  conjoints(d, d.ref).forEach(c => parSang(c.id, 'conjoint'));
  const file = [...r.keys()];
  while (file.length) {
    const x = file.shift(), b = r.get(x);
    const voisins = [...conjoints(d, x).map(c => c.id), ...parents(d, x), ...unionsDe(d, x).flatMap(u => enfants(d, u.id).map(e => e.id)),
      ...personne(d, x).filiations.flatMap(f => enfants(d, f.union).map(e => e.id))];
    for (const v of voisins) if (!r.has(v)) { r.set(v, b); file.push(v); }
  }
  d.personnes.forEach(p => poser(p.id, 'autre'));
  return r;
}

/* ---------- Placement ---------- */

const LARG = 216, ECART = 44, ECART_BLOC = 30, COULOIR = 13;
const annee = p => +(/\d{4}/.exec(p.naissance)?.[0] ?? 9999);

function composantes(d) {
  const vus = new Set(), res = [];
  for (const p of d.personnes) {
    if (vus.has(p.id)) continue;
    const ids = [], file = [p.id]; vus.add(p.id);
    while (file.length) {
      const x = file.shift(); ids.push(x);
      const lies = [...unionsDe(d, x), ...personne(d, x).filiations.map(f => union(d, f.union))];
      for (const u of lies) for (const y of [...u.partenaires, ...enfants(d, u.id).map(e => e.id)]) if (!vus.has(y)) { vus.add(y); file.push(y); }
    }
    res.push(ids);
  }
  return res;
}

function generations(d, ids, enf) {
  const g = new Map([[ids[0], 0]]), file = [ids[0]], dans = new Set(ids);
  const us = d.unions.filter(u => [...u.partenaires, ...enf.get(u.id)].some(x => dans.has(x)));
  while (file.length) {
    const x = file.shift(), n = g.get(x), mettre = (y, v) => { if (!g.has(y)) { g.set(y, v); file.push(y); } };
    for (const u of us) {
      if (u.partenaires.includes(x)) { u.partenaires.forEach(y => mettre(y, n)); enf.get(u.id).forEach(y => mettre(y, n + 1)); }
      if (enf.get(u.id).includes(x)) { enf.get(u.id).forEach(y => mettre(y, n)); u.partenaires.forEach(y => mettre(y, n - 1)); }
    }
  }
  // Mariages entre générations : on descend jusqu'à ce que chaque enfant soit sous ses parents (borné si c'est insoluble).
  for (let i = 0, bouge = true; bouge && i < ids.length + 5; i++) {
    bouge = false;
    for (const u of us) {
      const m = Math.max(...u.partenaires.map(x => g.get(x)));
      for (const x of u.partenaires) if (g.get(x) < m) { g.set(x, m); bouge = true; }
      for (const x of enf.get(u.id)) if (g.get(x) <= m) { g.set(x, m + 1); bouge = true; }
    }
  }
  const min = Math.min(...g.values());
  for (const [k, v] of g) g.set(k, v - min);
  return { g, us };
}

// Positions les plus proches des souhaits sans chevauchement, ordre conservé (régression isotone).
function ranger(blocs, souhaits) {
  let cumul = 0;
  const groupes = [];
  blocs.forEach((b, i) => {
    groupes.push({ somme: souhaits[i] - cumul, n: 1 });
    cumul += b.larg + ECART_BLOC;
    while (groupes.length > 1) {
      const y = groupes.at(-1), x = groupes.at(-2);
      if (x.somme / x.n <= y.somme / y.n) break;
      groupes.pop(); x.somme += y.somme; x.n += y.n;
    }
  });
  let i = 0; cumul = 0;
  for (const gr of groupes) for (let k = 0; k < gr.n; k++) { blocs[i].x = gr.somme / gr.n + cumul; cumul += blocs[i].larg + ECART_BLOC; i++; }
}

function placerComposante(d, ids, enf) {
  const { g, us } = generations(d, ids, enf);
  const parBloc = new Map(), rangs = [];
  const memeRang = id => conjoints(d, id).map(c => c.id).filter(x => g.get(x) === g.get(id));

  const faireBloc = id => {
    const groupe = [], file = [id], vus = new Set(file);
    while (file.length) { const x = file.shift(); groupe.push(x); memeRang(x).forEach(y => { if (!vus.has(y)) { vus.add(y); file.push(y); } }); }
    const centre = groupe.reduce((a, b) => (memeRang(b).length > memeRang(a).length ? b : a));
    const ordre = [centre], poses = new Set(ordre);
    const etendre = (x, cote) => memeRang(x).forEach((y, i) => {
      if (poses.has(y)) return;
      const c = cote ?? (i % 2 ? 'g' : 'd');
      poses.add(y); c === 'g' ? ordre.unshift(y) : ordre.push(y); etendre(y, c);
    });
    etendre(centre, null);
    if (ordre.length === 2 && personne(d, ordre[0]).sexe === 'F' && personne(d, ordre[1]).sexe === 'M') ordre.reverse();
    const b = { ids: ordre, x: 0, larg: ordre.length * LARG + (ordre.length - 1) * ECART };
    ordre.forEach(x => parBloc.set(x, b));
    return b;
  };
  const visiter = id => {
    if (parBloc.has(id)) return;
    const b = faireBloc(id);
    (rangs[g.get(id)] ??= []).push(b);
    for (const x of b.ids) for (const u of us) if (u.partenaires.includes(x))
      [...enf.get(u.id)].sort((a, c) => annee(personne(d, a)) - annee(personne(d, c))).forEach(visiter);
  };
  [...ids].sort((a, b) => g.get(a) - g.get(b)).forEach(visiter);
  rangs.forEach(r => ranger(r, r.map(() => 0)));

  const decal = id => parBloc.get(id).ids.indexOf(id) * (LARG + ECART) + LARG / 2;
  const px = id => parBloc.get(id).x + decal(id);
  const moy = l => l.reduce((a, b) => a + b, 0) / l.length;
  // Point d'où descendent les enfants : l'espace juste à côté du conjoint le plus éloigné du centre du bloc.
  const ancre = u => {
    const [a, b] = u.partenaires;
    if (a === undefined) return moy(enf.get(u.id).map(px));
    if (b === undefined) return px(a);
    if (g.get(a) !== g.get(b)) return px(g.get(a) > g.get(b) ? a : b);
    const [l, r] = px(a) < px(b) ? [a, b] : [b, a];
    return memeRang(l).length > memeRang(r).length ? px(r) - (LARG + ECART) / 2 : px(l) + (LARG + ECART) / 2;
  };
  const unionsParents = new Map(ids.map(x => [x, us.filter(u => enf.get(u.id).includes(x) && u.partenaires.length)]));
  const unionsEnfants = new Map(ids.map(x => [x, us.filter(u => u.partenaires.includes(x) && enf.get(u.id).length)]));

  const passe = (r, descend, trier) => {
    const infos = r.map((b, i) => {
      const cles = [], cibles = [];
      if (descend) {
        const xs = b.ids.map(x => unionsParents.get(x).length ? moy(unionsParents.get(x).map(ancre)) : null);
        const connus = xs.filter(x => x !== null);
        if (trier && connus.length > 1 && xs.find(x => x !== null) > xs.findLast(x => x !== null)) { b.ids.reverse(); xs.reverse(); }
        xs.forEach((x, k) => { if (x !== null) { cles.push(x); cibles.push(x - decal(b.ids[k])); } });
      } else for (const u of new Set(b.ids.flatMap(x => unionsEnfants.get(x)))) {
        const m = moy(enf.get(u.id).map(px));
        cles.push(m); cibles.push(m - (ancre(u) - b.x));
      }
      return { b, i, cle: cles.length ? moy(cles) : b.x + b.larg / 2, cible: cibles.length ? moy(cibles) : b.x };
    });
    if (trier) infos.sort((a, b) => a.cle - b.cle || a.i - b.i);
    infos.forEach((o, i) => (r[i] = o.b));
    ranger(r, infos.map(o => o.cible));
  };
  const balayer = trier => {
    for (let i = 1; i < rangs.length; i++) passe(rangs[i], true, trier);
    for (let i = rangs.length - 2; i >= 0; i--) passe(rangs[i], false, trier);
  };
  const cout = () => {
    const traits = us.flatMap(u => u.partenaires.length ? enf.get(u.id).map(e => [g.get(e), ancre(u), px(e)]) : []);
    let c = 0;
    traits.forEach(([ga, a1, a2], i) => {
      c += Math.abs(a1 - a2) / 1000;
      for (let j = 0; j < i; j++) { const [gb, b1, b2] = traits[j]; if (ga === gb && (a1 - b1) * (a2 - b2) < -1) c += 1; }
    });
    return c;
  };
  const photo = () => rangs.map(r => r.map(b => ({ b, ids: [...b.ids], x: b.x })));
  const remettre = f => f.forEach((r, i) => (rangs[i] = r.map(o => Object.assign(o.b, { ids: [...o.ids], x: o.x }))));
  for (let i = 0; i < 8; i++) balayer(false);
  let mieux = photo(), min = cout();
  for (let i = 0; i < 20; i++) {
    balayer(true); balayer(false); balayer(false);
    const c = cout();
    if (c < min) { min = c; mieux = photo(); }
  }
  remettre(mieux);
  for (let i = 0; i < 10; i++) balayer(false);
  if (cout() > min) remettre(mieux);

  const xs = ids.map(px), gauche = Math.min(...xs) - LARG / 2;
  return {
    larg: Math.max(...xs) + LARG / 2 - gauche,
    pos: ids.map(id => ({ id, x: px(id) - gauche, g: g.get(id) })),
    unions: us.map(u => ({ u, x: ancre(u) - gauche })),
  };
}

// hauteur(id) → hauteur de la case. Renvoie des positions absolues, prêtes à dessiner.
function placer(d, hauteur) {
  const cases = new Map(), liens = [];
  const enf = new Map(d.unions.map(u => [u.id, enfants(d, u.id).map(e => e.id)]));
  let x0 = 0;
  for (const ids of composantes(d)) {
    const c = placerComposante(d, ids, enf);
    c.pos.forEach(p => cases.set(p.id, { x: p.x + x0, g: p.g }));
    c.unions.forEach(o => liens.push({ u: o.u, x: o.x + x0, enfants: enf.get(o.u.id) }));
    x0 += c.larg + 120;
  }
  const n = Math.max(-1, ...[...cases.values()].map(c => c.g)) + 1;
  const haut = Array(n).fill(0), couloirs = Array.from({ length: n }, () => []);
  for (const [id, c] of cases) haut[c.g] = Math.max(haut[c.g], hauteur(id));
  // Chaque fratrie a son propre couloir horizontal quand elle en croise une autre.
  for (const l of liens) {
    const ps = l.u.partenaires.map(id => cases.get(id));
    l.g = ps.length ? Math.max(...ps.map(p => p.g)) : Math.min(...l.enfants.map(e => cases.get(e).g)) - 1;
    l.ecarte = ps.length === 2 && ps[0].g === ps[1].g && Math.abs(ps[0].x - ps[1].x) > LARG + ECART + 1;
    if (l.g < 0) { l.couloir = 0; continue; }
    const xs = [l.x, ...(l.ecarte ? ps.map(p => p.x) : []), ...l.enfants.map(e => cases.get(e).x)];
    const [a, b] = [Math.min(...xs) - 8, Math.max(...xs) + 8], voies = couloirs[l.g];
    let v = voies.findIndex(occ => occ.every(([p, q]) => b < p || a > q));
    if (v < 0) v = voies.push([]) - 1;
    voies[v].push([a, b]); l.couloir = v;
  }
  const y = [];
  let bas = liens.some(l => l.g < 0) ? 40 : 0;
  for (let i = 0; i < n; i++) { y[i] = bas; bas += haut[i] + (i < n - 1 ? 64 : 24) + COULOIR * couloirs[i].length; }
  for (const c of cases.values()) { c.y = y[c.g]; c.h = haut[c.g]; }
  for (const l of liens) {
    l.yLien = l.g < 0 ? 0 : y[l.g] + haut[l.g] / 2;
    l.yBas = l.g < 0 ? 0 : y[l.g] + haut[l.g];
    l.yBarre = l.g < 0 ? 16 : l.yBas + 26 + COULOIR * l.couloir;
  }
  return { cases, liens, larg: Math.max(0, x0 - 120), haut: bas };
}

if (typeof module !== 'undefined') module.exports = {
  LARG, arbreVide, nouvelId, personne, union, enfants, unionsDe, parents, conjoints, ajouterParent, ajouterEnfant, ajouterConjoint,
  ajouterFratrie, supprimerPersonne, lireArbre, parente, branches, placer,
};
