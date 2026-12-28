/* Mémoire de l'appli, écriture et chargement depuis Supabase. */
import { sb, colonneManquante } from '../supabase.js';
import { toast } from '../ui.js';
import { t, langueCourante, setLangue } from '../i18n.js';
import { moisCourant, moisPrecedent, setDevise } from '../helpers.js';
import { erreurReseau, garderCopie, lireCopie, enAttente, mettreEnAttente, envoyerAttente, bandeau } from '../hors-ligne.js';

export const vue = document.getElementById('vue');

export const etat = {
  session: null,
  profil: null,
  charges: [],
  revenus: [],
  depenses: [],
  epargne: [],
  mois: moisCourant(),
  onglet: 'tableau',
  filtreNature: 'tout',
  horsLigne: false
};

export const uid = () => etat.session.user.id;

/* ====================== Écriture en base ====================== */

/* Colonnes ajoutées par les migrations : si la base ne les connaît pas
   encore, la ligne est enregistrée sans elles plutôt que perdue. */
const COLONNES_OPTIONNELLES = ['date_debut', 'derniere_conversion', 'epargne_initiale', 'langue', 'devise'];

/* Dernière ligne réellement écrite, relue depuis la base. */
export let derniereLigneEcrite = null;

/* Renvoie null et la ligne écrite, ou une erreur exploitable. On demande
   toujours la ligne en retour : sans elle, impossible de distinguer un
   enregistrement réussi d'une ligne refusée en silence. */
export async function ecrire(table, donnees, id) {
  /* Sans réseau, une nouvelle dépense est gardée sur l'appareil et partira
     au retour du réseau. Le reste demande une connexion. */
  const garderPourPlusTard = () => {
    if (table !== 'depenses' || id) return { message: t('off.onlyExpenses') };
    derniereLigneEcrite = { ...donnees, user_id: uid(), id: `attente-${Date.now()}` };
    mettreEnAttente(uid(), derniereLigneEcrite);
    return null;
  };
  if (!navigator.onLine) return garderPourPlusTard();

  const envoyer = (contenu) => (id
    ? sb.from(table).update(contenu).eq('id', id).select()
    : sb.from(table).insert({ ...contenu, user_id: uid() }).select());

  const vide = { message: `Aucune ligne enregistrée dans « ${table} ». La base a accepté la requête sans écrire, ce qui vient en général d'une règle RLS incomplète sur cette table.` };

  let { data, error } = await envoyer(donnees);
  if (error && erreurReseau(error)) return garderPourPlusTard();
  if (!error) {
    derniereLigneEcrite = data && data[0] ? data[0] : null;
    return derniereLigneEcrite ? null : vide;
  }

  const colonne = colonneManquante(error);
  if (colonne && Object.prototype.hasOwnProperty.call(donnees, colonne) && COLONNES_OPTIONNELLES.includes(colonne)) {
    const allege = { ...donnees };
    delete allege[colonne];
    const seconde = await envoyer(allege);
    if (!seconde.error) {
      derniereLigneEcrite = seconde.data && seconde.data[0] ? seconde.data[0] : null;
      if (!derniereLigneEcrite) return vide;
      toast(t('common.savedWithout', { c: colonne }), 'neutre');
      return null;
    }
    return seconde.error;
  }

  console.error(`Échec d'écriture sur ${table}`, error);
  return error;
}

/* ====================== Chargement ====================== */

export async function charger() {
  const debut = moisPrecedent(etat.mois, 11) + '-01';

  const [profil, charges, revenus, depenses, epargne] = await Promise.all([
    sb.from('profiles').select('*').eq('id', uid()).maybeSingle(),
    sb.from('charges').select('*').order('montant', { ascending: false }),
    sb.from('revenus').select('*').order('montant', { ascending: false }),
    sb.from('depenses').select('*').gte('date', debut).order('date', { ascending: false }),
    sb.from('epargne_mouvements').select('*').order('date', { ascending: false })
  ]);

  if (charges.error || revenus.error || depenses.error) {
    const erreur = charges.error || revenus.error || depenses.error;
    const copie = erreurReseau(erreur) ? lireCopie(uid()) : null;
    if (copie) return chargerCopie(copie);
    console.error(erreur);
    toast(t(erreurReseau(erreur) ? 'off.noCopy' : 'common.loadError'), 'ko');
    return false;
  }

  etat.profil = profil.data || { prenom: null, objectif_epargne: 0, onboarding_done: false, devise: 'EUR', langue: langueCourante(), epargne_initiale: 0 };
  etat.charges = charges.data || [];
  etat.revenus = revenus.data || [];
  etat.depenses = depenses.data || [];
  /* La table épargne peut manquer si la migration n'a pas encore été jouée. */
  etat.epargne = epargne.error ? [] : (epargne.data || []);

  garderCopie(uid(), { profil: etat.profil, charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, epargne: etat.epargne });
  etat.horsLigne = false;
  bandeau(false);
  return appliquer();
}

/* Sans réseau : la dernière copie gardée sur l'appareil. */
function chargerCopie(copie) {
  Object.assign(etat, { profil: copie.profil, charges: copie.charges, revenus: copie.revenus, depenses: copie.depenses, epargne: copie.epargne || [] });
  etat.horsLigne = true;
  bandeau(true, copie.le);
  return appliquer();
}

function appliquer() {
  /* Les dépenses pas encore envoyées s'affichent avec les autres. */
  const attente = enAttente(uid());
  if (attente.length) etat.depenses = [...attente, ...etat.depenses].sort((a, b) => (a.date < b.date ? 1 : -1));

  setDevise(etat.profil.devise || 'EUR');
  if (etat.profil.langue && etat.profil.langue !== langueCourante()) setLangue(etat.profil.langue);

  return true;
}

/* Au retour du réseau : envoie les dépenses gardées sur l'appareil. */
export async function envoyerDepensesEnAttente() {
  if (!enAttente(uid()).length) return 0;
  await sb.auth.getSession(); // renouvelle la session si elle a expiré entre-temps
  const n = await envoyerAttente(uid(), async (contenu) => {
    const { data, error } = await sb.from('depenses').insert(contenu).select();
    return error || (data && data[0] ? null : { message: 'refus' });
  });
  if (n) toast(t('off.sent', { n }));
  return n;
}

/* Rafraîchir et redessiner l'écran. app.js fournit les vraies fonctions au
   démarrage (brancherEcran) : les autres fichiers les appellent d'ici, ce qui
   évite que deux fichiers s'importent l'un l'autre. */
const ecran = { rafraichir: async () => {}, rendre: () => {} };
export const rafraichir = () => ecran.rafraichir();
export const rendre = () => ecran.rendre();
export function brancherEcran(fonctions) { Object.assign(ecran, fonctions); }
