import { sb, messageErreur, deconnexion, sessionRequise } from './supabase.js';
import { toast, ech, confirmer } from './ui.js';
import { t, setLangue } from './i18n.js';
import {
  moisSuivant, moisPrecedent, moisCourant, nettoyerLibelle, montantValide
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
import { ouvrirChoixMois, changerDevise } from './app/reglages.js';
import { supprimerCompte, exporter } from './app/exports.js';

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
