/* Choix du mois et changement de devise. */
import { sb } from '../supabase.js';
import { ech, ouvrirModale, fermerModale, toast } from '../ui.js';
import { t } from '../i18n.js';
import { tauxChange } from '../devises.js';
import { moisCourant, moisDepuisCle, deviseCourante, setDevise } from '../helpers.js';
import { etat, rafraichir, uid } from './etat.js';

/* ---------------------- Sélecteur de mois ---------------------- */

export function ouvrirChoixMois() {
  let annee = Number(etat.mois.slice(0, 4));

  const grille = () => {
    const courant = moisCourant();
    return Array.from({ length: 12 }, (_, i) => {
      const cle = `${annee}-${String(i + 1).padStart(2, '0')}`;
      const libelle = moisDepuisCle(cle).toLocaleDateString(document.documentElement.lang || 'fr', { month: 'short' });
      const classes = ['case-mois'];
      if (cle === etat.mois) classes.push('actif');
      if (cle === courant) classes.push('aujourdhui');
      return `<button class="${classes.join(' ')}" data-mois-cible="${cle}">${ech(libelle)}</button>`;
    }).join('');
  };

  const fond = ouvrirModale(t('common.chooseMonth'), `
    <div class="nav-annee">
      <button class="icone-btn" data-annee="-1" aria-label="-1">‹</button>
      <strong id="anneeCourante">${annee}</strong>
      <button class="icone-btn" data-annee="1" aria-label="+1">›</button>
    </div>
    <div class="grille-mois" id="grilleMois">${grille()}</div>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-aujourdhui>${ech(t('common.thisMonth'))}</button>
    </div>`);

  const rafraichirGrille = () => {
    fond.querySelector('#anneeCourante').textContent = annee;
    fond.querySelector('#grilleMois').innerHTML = grille();
    brancherGrille();
  };

  const brancherGrille = () => {
    fond.querySelectorAll('[data-mois-cible]').forEach((b) => {
      b.onclick = async () => {
        etat.mois = b.dataset.moisCible;
        fermerModale();
        await rafraichir();
      };
    });
  };

  fond.querySelectorAll('[data-annee]').forEach((b) => {
    b.onclick = () => { annee += Number(b.dataset.annee); rafraichirGrille(); };
  });
  fond.querySelector('[data-aujourdhui]').onclick = async () => {
    etat.mois = moisCourant();
    fermerModale();
    await rafraichir();
  };
  brancherGrille();
}

/* ---------------------- Devise ---------------------- */

export async function changerDevise(nouvelle) {
  const ancienne = deviseCourante();
  if (nouvelle === ancienne) return;

  const nbLignes = etat.charges.length + etat.revenus.length + etat.depenses.length + etat.epargne.length;

  /* Retour à la devise précédente : on réutilise l'inverse exact du taux
     appliqué à l'aller, pour retrouver les montants d'origine au centime. */
  const memo = etat.profil.derniere_conversion || null;
  const retourEnArriere = Boolean(memo && memo.de === nouvelle && memo.vers === ancienne && Number(memo.taux));

  let taux = null;
  if (retourEnArriere) {
    taux = 1 / Number(memo.taux);
  } else {
    try {
      taux = await tauxChange(ancienne, nouvelle);
    } catch (erreur) {
      console.warn(erreur);
    }
  }

  const appliquer = async (convertir) => {
    const memoire = convertir && taux && !retourEnArriere ? { de: ancienne, vers: nouvelle, taux } : null;
    await sb.from('profiles').update({ devise: nouvelle, derniere_conversion: memoire }).eq('id', uid());
    etat.profil.derniere_conversion = memoire;
    setDevise(nouvelle);

    if (convertir && taux) {
      const conv = (v) => Math.round(Number(v) * taux * 100) / 100;
      await Promise.all([
        ...etat.charges.map((c) => sb.from('charges').update({ montant: conv(c.montant) }).eq('id', c.id)),
        ...etat.revenus.map((r) => sb.from('revenus').update({ montant: conv(r.montant) }).eq('id', r.id)),
        ...etat.depenses.map((d) => sb.from('depenses').update({ montant: conv(d.montant) }).eq('id', d.id)),
        ...etat.epargne.map((m) => sb.from('epargne_mouvements').update({ montant: conv(m.montant) }).eq('id', m.id)),
        sb.from('profiles').update({
          objectif_epargne: conv(etat.profil.objectif_epargne || 0),
          epargne_initiale: conv(etat.profil.epargne_initiale || 0)
        }).eq('id', uid())
      ]);
      toast(t('prof.converted'));
    }
    fermerModale();
    await rafraichir();
  };

  if (!taux) {
    toast(t('prof.rateError'), 'ko');
    return appliquer(false);
  }

  const fond = ouvrirModale(t('prof.convertTitle'), `
    <p>${ech(t('prof.convertText', { a: ancienne, b: nouvelle, t: taux < 0.01 ? taux.toExponential(3) : taux.toFixed(4), n: nbLignes }))}</p>
    ${retourEnArriere ? `<div class="alerte alerte-ok">${ech(t('prof.backToOrigin'))}</div>` : ''}
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-non>${ech(t('prof.convertNo'))}</button>
      <button class="btn btn-principal" data-oui>${ech(t('prof.convertYes'))}</button>
    </div>`);
  fond.querySelector('[data-non]').onclick = () => appliquer(false);
  fond.querySelector('[data-oui]').onclick = (e) => { e.target.disabled = true; appliquer(true); };
}
