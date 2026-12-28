/* Branchement des boutons de l'écran affiché. */
import { sb, messageErreur, deconnexion } from '../supabase.js';
import { confirmer, toast } from '../ui.js';
import { t, setLangue } from '../i18n.js';
import {
  moisSuivant, moisPrecedent, moisCourant, nettoyerLibelle, montantValide
} from '../helpers.js';
import { vue, etat, rafraichir, rendre, uid } from './etat.js';
import {
  ouvrirCharge, ouvrirDepense, ouvrirRevenu, ouvrirMouvement
} from './formulaires/saisies.js';
import {
  ouvrirSoldeInitial, ouvrirCorrectionSolde, ouvrirMotDePasse
} from './formulaires/compte.js';
import { ouvrirChoixMois, changerDevise } from './reglages.js';
import { installer } from '../hors-ligne.js';
import { supprimerCompte, exporter } from './exports.js';

/* ====================== Branchement ====================== */

export function brancher() {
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

  vue.querySelectorAll('[data-installer]').forEach((b) => { b.onclick = async () => { await installer(); rendre(); }; });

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
