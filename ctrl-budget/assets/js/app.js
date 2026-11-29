import { sb, messageErreur, deconnexion, sessionRequise } from './supabase.js';
import { toast, ech, ouvrirModale, fermerModale, confirmer } from './ui.js';
import { t, setLangue } from './i18n.js';
import { tauxChange } from './devises.js';
import {
  moisCourant, moisDepuisCle, deviseCourante, setDevise, telechargerCSV, versCSV, libelleNature,
  categorie, libelleTypeRevenu, moisSuivant, moisPrecedent, nettoyerLibelle, montantValide
} from './helpers.js';
import { charger, vue, etat, uid, brancherEcran } from './app/etat.js';
import { vueTableau } from './app/vues/tableau.js';
import { vueCharges } from './app/vues/charges.js';
import { vueDepenses } from './app/vues/depenses.js';
import { vueCredits } from './app/vues/credits.js';
import { vueEpargne } from './app/vues/epargne.js';
import { vueProfil } from './app/vues/profil.js';
import {
  ouvrirCharge, ouvrirDepense, ouvrirRevenu, ouvrirMouvement
} from './app/formulaires/saisies.js';
import {
  ouvrirSoldeInitial, ouvrirCorrectionSolde, ouvrirMotDePasse
} from './app/formulaires/compte.js';

async function rafraichir() {
  try {
    await charger();
  } catch (erreur) {
    console.error('Erreur de chargement', erreur);
    toast(`${t('common.loadError')} ${erreur.message || ''}`.trim(), 'ko');
  }
  rendre();
}

/* ====================== Rendu ====================== */

function rendre() {
  try {
    rendreVues();
  } catch (erreur) {
    console.error('Erreur de rendu', erreur);
    vue.innerHTML = `<div class="conteneur"><div class="alerte alerte-danger" style="margin-top:20px">
      ${ech(t('common.renderError'))}<br><code style="font-size:.82rem">${ech(erreur.message || erreur)}</code>
    </div></div>`;
  }
}

function rendreVues() {
  traduireCoquille();
  document.querySelectorAll('.onglet').forEach((b) => {
    if (b.dataset.vue === etat.onglet) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });

  const vues = { tableau: vueTableau, charges: vueCharges, depenses: vueDepenses, credits: vueCredits, epargne: vueEpargne, reglages: vueProfil };
  vue.innerHTML = `<div class="conteneur">${vues[etat.onglet]()}</div>`;
  brancher();
}

function traduireCoquille() {
  const libelles = {
    tableau: 'nav.dashboard', charges: 'nav.charges', depenses: 'nav.expenses',
    credits: 'nav.credits', epargne: 'nav.savings', reglages: 'nav.profile'
  };
  document.querySelectorAll('.onglet').forEach((b) => { b.textContent = t(libelles[b.dataset.vue]); });
  const ajout = document.getElementById('btnAjoutRapide');
  if (ajout) ajout.textContent = t('nav.addExpense');
  const profil = document.querySelector('.etiquette-profil');
  if (profil) profil.textContent = t('nav.profile');
}


/* ---------------------- Sélecteur de mois ---------------------- */

function ouvrirChoixMois() {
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

async function changerDevise(nouvelle) {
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

/* ====================== Exports ====================== */

function exporter(quoi) {
  if (quoi === 'charges') {
    return telechargerCSV(`ctrl-budget-charges-${etat.mois}.csv`, versCSV([
      { titre: t('common.label'), valeur: (c) => c.libelle },
      { titre: t('common.amount'), valeur: (c) => c.montant },
      { titre: t('common.nature'), valeur: (c) => libelleNature(c.nature) },
      { titre: t('common.category'), valeur: (c) => categorie(c.categorie).libelle },
      { titre: t('charges.debitDay'), valeur: (c) => c.jour_prelevement || '' },
      { titre: t('charges.start'), valeur: (c) => c.date_debut || '' },
      { titre: t('charges.end'), valeur: (c) => c.date_fin || '' }
    ], etat.charges));
  }

  if (quoi === 'depenses') {
    const lignes = etat.depenses.filter((d) => d.date.slice(0, 7) === etat.mois);
    return telechargerCSV(`ctrl-budget-depenses-${etat.mois}.csv`, versCSV([
      { titre: t('common.date'), valeur: (d) => d.date },
      { titre: t('common.label'), valeur: (d) => d.libelle },
      { titre: t('common.amount'), valeur: (d) => d.montant },
      { titre: t('common.category'), valeur: (d) => categorie(d.categorie).libelle }
    ], lignes));
  }

  const tout = [
    ...etat.revenus.map((r) => ({ type: t('prof.income'), date: r.mois || '-', libelle: r.libelle, montant: r.montant, detail: libelleTypeRevenu(r.type) })),
    ...etat.charges.map((c) => ({ type: t('nav.charges'), date: c.date_fin || '-', libelle: c.libelle, montant: c.montant, detail: libelleNature(c.nature) })),
    ...etat.depenses.map((d) => ({ type: t('nav.expenses'), date: d.date, libelle: d.libelle, montant: d.montant, detail: categorie(d.categorie).libelle })),
    ...etat.epargne.map((m) => ({ type: t('nav.savings'), date: m.date, libelle: m.libelle || '-', montant: m.montant, detail: m.sens === 'retrait' ? t('sav.withdrawal') : t('sav.deposit') }))
  ];

  telechargerCSV('ctrl-budget-mes-donnees.csv', versCSV([
    { titre: 'Type', valeur: (l) => l.type },
    { titre: t('common.date'), valeur: (l) => l.date },
    { titre: t('common.label'), valeur: (l) => l.libelle },
    { titre: t('common.amount'), valeur: (l) => l.montant },
    { titre: t('common.nature'), valeur: (l) => l.detail }
  ], tout));
}

async function supprimerCompte() {
  const ok = await confirmer(t('prof.deleteTitle'), t('prof.deleteText'), t('prof.deleteConfirm'));
  if (!ok) return;
  const { error } = await sb.rpc('supprimer_mon_compte');
  if (error) {
    console.error(error);
    return toast(t('prof.deleteFailed'), 'ko');
  }
  await sb.auth.signOut();
  location.replace('/?compte=supprime');
}

/* ====================== Branchement ====================== */

function brancher() {
  const trouver = (liste, id) => liste.find((x) => String(x.id) === id);

  vue.querySelectorAll('[data-mois]').forEach((b) => {
    b.onclick = async () => {
      etat.mois = Number(b.dataset.mois) > 0 ? moisSuivant(etat.mois) : moisPrecedent(etat.mois);
      await rafraichir();
    };
  });

  const choix = vue.querySelector('[data-choisir-mois]');
  if (choix) choix.onclick = ouvrirChoixMois;

  const retourMois = vue.querySelector('[data-mois-courant]');
  if (retourMois) retourMois.onclick = async () => { etat.mois = moisCourant(); await rafraichir(); };

  vue.querySelectorAll('[data-filtre]').forEach((b) => {
    b.onclick = () => { etat.filtreNature = b.dataset.filtre; rendre(); };
  });

  const brancherUn = (selecteur, action) => {
    const el = vue.querySelector(selecteur);
    if (el) el.onclick = action;
  };

  brancherUn('[data-nouvelle-charge]', () => ouvrirCharge(null));
  brancherUn('[data-nouvelle-depense]', () => ouvrirDepense(null));
  brancherUn('[data-nouveau-revenu]', () => ouvrirRevenu(null));
  brancherUn('[data-nouveau-mouvement]', () => ouvrirMouvement(null));
  brancherUn('[data-solde-initial]', ouvrirSoldeInitial);
  brancherUn('[data-corriger-solde]', ouvrirCorrectionSolde);
  brancherUn('[data-changer-mdp]', ouvrirMotDePasse);
  brancherUn('[data-supprimer-compte]', supprimerCompte);

  vue.querySelectorAll('[data-modifier-charge]').forEach((b) => { b.onclick = () => ouvrirCharge(trouver(etat.charges, b.dataset.modifierCharge)); });
  vue.querySelectorAll('[data-modifier-depense]').forEach((b) => { b.onclick = () => ouvrirDepense(trouver(etat.depenses, b.dataset.modifierDepense)); });
  vue.querySelectorAll('[data-modifier-revenu]').forEach((b) => { b.onclick = () => ouvrirRevenu(trouver(etat.revenus, b.dataset.modifierRevenu)); });
  vue.querySelectorAll('[data-modifier-mouvement]').forEach((b) => { b.onclick = () => ouvrirMouvement(trouver(etat.epargne, b.dataset.modifierMouvement)); });

  vue.querySelectorAll('[data-supprimer-charge]').forEach((b) => {
    b.onclick = async () => {
      const charge = trouver(etat.charges, b.dataset.supprimerCharge);
      if (!await confirmer(t('charges.deleteTitle'), t('charges.deleteText', { l: charge.libelle }), t('common.delete'))) return;
      const { error } = await sb.from('charges').delete().eq('id', charge.id);
      if (error) return toast(messageErreur(error), 'ko');
      toast(t('common.deleted'));
      await rafraichir();
    };
  });

  vue.querySelectorAll('[data-supprimer-depense]').forEach((b) => {
    b.onclick = async () => {
      const { error } = await sb.from('depenses').delete().eq('id', b.dataset.supprimerDepense);
      if (error) return toast(messageErreur(error), 'ko');
      toast(t('common.deleted'));
      await rafraichir();
    };
  });

  vue.querySelectorAll('[data-supprimer-revenu]').forEach((b) => {
    b.onclick = async () => {
      const revenu = trouver(etat.revenus, b.dataset.supprimerRevenu);
      if (!await confirmer(t('prof.deleteIncome'), t('prof.deleteIncomeText', { l: revenu.libelle }), t('common.delete'))) return;
      const { error } = await sb.from('revenus').delete().eq('id', revenu.id);
      if (error) return toast(messageErreur(error), 'ko');
      toast(t('common.deleted'));
      await rafraichir();
    };
  });

  vue.querySelectorAll('[data-supprimer-mouvement]').forEach((b) => {
    b.onclick = async () => {
      const { error } = await sb.from('epargne_mouvements').delete().eq('id', b.dataset.supprimerMouvement);
      if (error) return toast(messageErreur(error), 'ko');
      toast(t('common.deleted'));
      await rafraichir();
    };
  });

  vue.querySelectorAll('[data-export]').forEach((b) => { b.onclick = () => exporter(b.dataset.export); });

  vue.querySelectorAll('[data-deconnexion]').forEach((b) => {
    b.onclick = async () => { b.disabled = true; await deconnexion(); };
  });

  const langue = vue.querySelector('#rgLangue');
  if (langue) langue.onchange = async () => {
    setLangue(langue.value);
    await sb.from('profiles').update({ langue: langue.value }).eq('id', uid());
    etat.profil.langue = langue.value;
    rendre();
    toast(t('common.saved'));
  };

  const devise = vue.querySelector('#rgDevise');
  if (devise) devise.onchange = () => changerDevise(devise.value);

  brancherUn('[data-enregistrer-profil]', async (e) => {
    const prenom = nettoyerLibelle(vue.querySelector('#rgPrenom').value).slice(0, 40);
    const objectif = montantValide(vue.querySelector('#rgObjectif').value) || 0;
    e.target.disabled = true;
    const { error } = await sb.from('profiles').upsert({ id: uid(), prenom: prenom || null, objectif_epargne: objectif, onboarding_done: true });
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');
    toast(t('common.saved'));
    await rafraichir();
  });
}

brancherEcran({ rafraichir, rendre });

/* ====================== Démarrage ====================== */

document.querySelectorAll('.onglet').forEach((b) => {
  b.onclick = () => { etat.onglet = b.dataset.vue; etat.filtreNature = 'tout'; rendre(); window.scrollTo({ top: 0 }); };
});

document.getElementById('btnProfil').onclick = () => {
  etat.onglet = 'reglages';
  rendre();
  window.scrollTo({ top: 0 });
};
document.getElementById('btnAjoutRapide').onclick = () => ouvrirDepense(null);

document.addEventListener('keydown', (e) => {
  const saisie = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (!saisie && e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && !document.querySelector('.modale-fond')) {
    e.preventDefault();
    ouvrirDepense(null);
  }
});

(async () => {
  etat.session = await sessionRequise();
  if (!etat.session) return;

  document.getElementById('avatar').textContent = (etat.session.user.email || '?')[0].toUpperCase();

  if (!await charger()) return;
  if (!etat.profil.onboarding_done) return location.replace('/onboarding.html');

  if (etat.profil.prenom) document.getElementById('avatar').textContent = etat.profil.prenom[0].toUpperCase();
  rendre();
})();
