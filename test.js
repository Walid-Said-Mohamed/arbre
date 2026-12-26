'use strict';
// Lancer : node test.js
const assert = require('node:assert');
const A = require('./arbre.js');

const d0 = () => A.arbreVide();
const add = (d, id, sexe = 'M', naissance = '') => {
  d.personnes.push({ id, prenom: id, nom: '', sexe, naissance, lieuNaissance: '', habitat: '', filiations: [] });
  return id;
};
const sansChevauchement = (d, nom) => {
  const p = A.placer(d, () => 100), l = [...p.cases.entries()];
  assert.equal(l.length, d.personnes.length, nom);
  for (const [i, a] of l) for (const [j, b] of l) if (i < j && a.g === b.g) assert(Math.abs(a.x - b.x) >= A.LARG, `${nom} : ${i}/${j} se chevauchent`);
  for (const q of d.personnes) for (const r of A.parents(d, q.id)) assert(p.cases.get(r).g < p.cases.get(q.id).g, `${nom} : ${r} doit être au-dessus de ${q.id}`);
  return p;
};

// Famille complète, construite case par case
const d = d0();
add(d, 'moi'); d.ref = 'moi';
A.ajouterFratrie(d, 'moi', add(d, 'soeur', 'F'));
assert.equal(A.parente(d, 'moi', 'soeur'), 'sœur', 'fratrie sans parents saisis');
sansChevauchement(d, 'fratrie seule');
A.ajouterParent(d, 'moi', add(d, 'pere'));
A.ajouterParent(d, 'moi', add(d, 'mere', 'F'));
assert.deepEqual(A.parents(d, 'soeur'), ['pere', 'mere'], 'la fratrie reçoit les mêmes parents');
A.ajouterParent(d, 'pere', add(d, 'gp')); A.ajouterParent(d, 'pere', add(d, 'gm', 'F'));
A.ajouterParent(d, 'mere', add(d, 'gp2')); A.ajouterParent(d, 'mere', add(d, 'gm2', 'F'));
A.ajouterFratrie(d, 'pere', add(d, 'oncle'));
A.ajouterConjoint(d, 'oncle', add(d, 'tante', 'F'));
A.ajouterEnfant(d, 'oncle', add(d, 'cousine', 'F'), A.unionsDe(d, 'oncle')[0].id);
A.ajouterFratrie(d, 'moi', add(d, 'demi'), 'pere');
A.ajouterConjoint(d, 'pere', add(d, 'belle', 'F'), 'divorce', A.unionsDe(d, 'pere').find(u => u.partenaires.length === 1).id);
A.ajouterConjoint(d, 'moi', add(d, 'femme', 'F'));
A.ajouterEnfant(d, 'moi', add(d, 'fils'), A.unionsDe(d, 'moi')[0].id);
A.ajouterEnfant(d, 'moi', add(d, 'adoptee', 'F'), A.unionsDe(d, 'moi')[0].id, 'adoption');
A.ajouterParent(d, 'adoptee', add(d, 'pereBio'));
A.ajouterParent(d, 'femme', add(d, 'beauPere'));
A.ajouterFratrie(d, 'femme', add(d, 'beauFrere'));
A.ajouterConjoint(d, 'fils', add(d, 'bru', 'F'));
A.ajouterEnfant(d, 'fils', add(d, 'petite', 'F'), A.unionsDe(d, 'fils')[0].id);
for (const [id, mot] of Object.entries({
  pere: 'père', gm: 'grand-mère', oncle: 'oncle', tante: 'tante par alliance', cousine: 'cousine germaine', demi: 'demi-frère', belle: 'belle-mère',
  femme: 'femme', fils: 'fils', adoptee: 'fille adoptive', beauPere: 'beau-père', beauFrere: 'beau-frère', bru: 'belle-fille', petite: 'petite-fille',
})) assert.equal(A.parente(d, 'moi', id), mot);
assert.equal(A.parente(d, 'petite', 'gp'), 'arrière-arrière-grand-père');
assert.equal(A.parente(d, 'gp', 'cousine'), 'petite-fille');
const b = A.branches(d);
assert.deepEqual(['moi', 'soeur', 'fils', 'cousine', 'demi', 'gm2', 'beauFrere'].map(x => b.get(x)), ['foyer', 'foyer', 'foyer', 'p0', 'p0', 'p1', 'conjoint']);
sansChevauchement(d, 'famille');

// Aller-retour JSON, et refus des fichiers et liens impossibles
assert.deepEqual(A.lireArbre(JSON.parse(JSON.stringify(d))), d);
assert.throws(() => A.lireArbre({ n: 1 }), /valide/);
assert.throws(() => A.ajouterParent(structuredClone(d), 'gp', 'petite'), /ancêtre/);
{ const c = structuredClone(d); add(c, 'x'); assert.throws(() => A.ajouterParent(c, 'moi', 'x'), /biologiques/); }

// Suppression : la fratrie reste liée, rien ne pointe dans le vide
{ const c = structuredClone(d); A.supprimerPersonne(c, 'pere'); A.supprimerPersonne(c, 'mere');
  assert.equal(A.parente(c, 'moi', 'soeur'), 'sœur'); sansChevauchement(c, 'après suppression'); A.lireArbre(c); }

// Mariages entre cousins, oncle et nièce, trois épouses
{ const c = structuredClone(d); A.ajouterConjoint(c, 'demi', 'cousine'); A.ajouterEnfant(c, 'demi', add(c, 'e1'), A.unionsDe(c, 'demi')[0].id); sansChevauchement(c, 'cousins'); }
{ const c = structuredClone(d); A.ajouterConjoint(c, 'beauFrere', 'petite'); sansChevauchement(c, 'générations différentes'); }
{ const c = d0(); add(c, 'h'); c.ref = 'h';
  for (const f of ['f1', 'f2', 'f3', 'f4']) { A.ajouterConjoint(c, 'h', add(c, f, 'F')); for (const k of [1, 2]) A.ajouterEnfant(c, 'h', add(c, f + k), A.unionsDe(c, f)[0].id); }
  assert.equal(A.parente(c, 'f11', 'f21'), 'demi-frère'); sansChevauchement(c, 'quatre épouses'); }

// 250 personnes au hasard : placement valide et rapide
{ let g = 7; const h = n => (g = (g * 48271) % 2147483647) % n;
  const c = d0(); add(c, 'n0'); c.ref = 'n0';
  while (c.personnes.length < 250) {
    const cible = c.personnes[h(c.personnes.length)].id, id = add(c, 'n' + c.personnes.length, h(2) ? 'M' : 'F'), t = structuredClone(c);
    try {
      const k = h(5);
      if (k === 0) A.ajouterParent(t, cible, id);
      else if (k === 1 && A.conjoints(t, cible).length < 2) A.ajouterConjoint(t, cible, id);
      else if (k === 2) A.ajouterFratrie(t, cible, id);
      else A.ajouterEnfant(t, cible, id, A.unionsDe(t, cible)[0]?.id);
      Object.assign(c, t);
    } catch { c.personnes.pop(); }
  }
  const t0 = Date.now(); sansChevauchement(c, 'grand arbre'); const ms = Date.now() - t0;
  console.log(`250 personnes placées en ${ms} ms`); assert(ms < 3000); }

console.log('Tous les tests passent.');
