import { messageErreur, sb, deconnexion, sessionRequise } from './supabase.js';
import { toast, ech, ouvrirModale, fermerModale, confirmer } from './ui.js';
import { t, setLangue } from './i18n.js';
import { tauxChange } from './devises.js';
import {
  libelleMois, deviner, nettoyerLibelle, montantValide, moisCourant, euro, moisDepuisCle,
  deviseCourante, setDevise, telechargerCSV, versCSV, libelleNature, categorie,
  libelleTypeRevenu, moisSuivant, moisPrecedent
} from './helpers.js';
import { charger, vue, etat, ecrire, derniereLigneEcrite, uid, brancherEcran } from './app/etat.js';
import { optionsNature, optionsCategorie, optionsTypeRevenu } from './app/gabarits.js';
import { vueTableau } from './app/vues/tableau.js';
import { vueCharges } from './app/vues/charges.js';
import { vueDepenses } from './app/vues/depenses.js';
import { vueCredits } from './app/vues/credits.js';
import { vueEpargne, etatEpargne } from './app/vues/epargne.js';
import { vueProfil } from './app/vues/profil.js';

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


/* ====================== Formulaires ====================== */

function ouvrirCharge(charge) {
  const c = charge || { libelle: '', montant: '', nature: 'fixe', categorie: 'autre', jour_prelevement: '', date_debut: '', date_fin: '', actif: true };

  const fond = ouvrirModale(charge ? t('charges.editTitle') : t('charges.newTitle'), `
    <div class="ligne-champs">
      <div class="champ"><label for="fLibelle">${ech(t('common.label'))}</label><input id="fLibelle" maxlength="60" value="${ech(c.libelle)}"></div>
      <div class="champ"><label for="fMontant">${ech(t('common.amount'))}</label><input id="fMontant" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(c.montant)}"></div>
    </div>
    <div class="ligne-champs">
      <div class="champ"><label for="fNature">${ech(t('common.nature'))}</label><select id="fNature">${optionsNature(c.nature)}</select></div>
      <div class="champ"><label for="fCategorie">${ech(t('common.category'))}</label><select id="fCategorie">${optionsCategorie(c.categorie)}</select></div>
    </div>
    <div class="ligne-champs">
      <div class="champ"><label for="fDebut">${ech(t('charges.start'))}</label><input id="fDebut" type="month" value="${ech((c.date_debut || '').slice(0, 7))}"><p class="aide">${ech(t('charges.startHelp'))}</p></div>
      <div class="champ"><label for="fFin">${ech(t('charges.end'))}</label><input id="fFin" type="month" value="${ech((c.date_fin || '').slice(0, 7))}"><p class="aide">${ech(t('charges.endHelp'))}</p></div>
    </div>
    <div id="fAlertePeriode"></div>
    <div class="champ"><label for="fJour">${ech(t('charges.debitDay'))}</label><input id="fJour" type="number" min="1" max="31" value="${ech(c.jour_prelevement || '')}"></div>
    <label class="case" style="margin-bottom:16px"><input type="checkbox" id="fActif" ${c.actif ? 'checked' : ''}><span>${ech(t('charges.active'))}</span></label>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  const q = (s) => fond.querySelector(s);

  /* Alerte dès la saisie, avant même de valider. */
  const verifierPeriode = () => {
    const debut = q('#fDebut').value;
    const fin = q('#fFin').value;
    const zone = q('#fAlertePeriode');
    if (debut && fin && fin < debut) {
      zone.innerHTML = `<div class="alerte alerte-danger" style="margin:0 0 14px">${ech(t('charges.endBeforeStart', { d: libelleMois(debut), f: libelleMois(fin) }))}</div>`;
    } else {
      zone.innerHTML = '';
    }
  };
  q('#fDebut').addEventListener('change', verifierPeriode);
  q('#fFin').addEventListener('change', verifierPeriode);
  verifierPeriode();

  let natureModifiee = Boolean(charge);
  q('#fNature').addEventListener('change', () => { natureModifiee = true; });
  q('#fLibelle').addEventListener('input', () => {
    const propose = deviner(q('#fLibelle').value);
    if (!natureModifiee) { q('#fNature').value = propose.nature; q('#fCategorie').value = propose.categorie; }
  });

  q('[data-valider]').onclick = async (e) => {
    const libelle = nettoyerLibelle(q('#fLibelle').value);
    const montant = montantValide(q('#fMontant').value);
    if (!libelle) return toast(t('common.labelRequired'), 'ko');
    if (montant === null) return toast(t('common.invalidAmount'), 'ko');

    const jour = Number(q('#fJour').value);
    const debut = q('#fDebut').value;
    const fin = q('#fFin').value;

    /* Une fin antérieure au début rend la charge invisible dans tous les
       mois : le cas le plus fréquent est une année laissée en arrière
       dans le sélecteur de mois. On refuse plutôt que d'enregistrer une
       ligne fantôme. */
    if (debut && fin && fin < debut) {
      return toast(t('charges.endBeforeStart', { d: libelleMois(debut), f: libelleMois(fin) }), 'ko');
    }

    const donnees = {
      libelle, montant,
      nature: q('#fNature').value,
      categorie: q('#fCategorie').value,
      jour_prelevement: jour >= 1 && jour <= 31 ? jour : null,
      date_debut: debut ? `${debut}-01` : null,
      date_fin: fin ? `${fin}-28` : null,
      actif: q('#fActif').checked
    };

    e.target.disabled = true;
    const error = await ecrire('charges', donnees, charge?.id);
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');

    const enregistree = derniereLigneEcrite;
    fermerModale();
    toast(t('common.saved'));

    /* Une charge qui démarre plus tard n'apparaît pas dans le mois affiché :
       on se place sur son premier mois pour qu'elle soit visible tout de suite. */
    const debutLigne = (enregistree?.date_debut || '').slice(0, 7);
    if (debutLigne && debutLigne > etat.mois) {
      etat.mois = debutLigne;
      toast(t('charges.shownFrom', { m: libelleMois(debutLigne) }), 'neutre');
    }

    await rafraichir();
  };
}

function ouvrirDepense(depense) {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const d = depense || { libelle: '', montant: '', categorie: 'alimentation', date: aujourdhui };

  const fond = ouvrirModale(depense ? t('exp.editTitle') : t('exp.newTitle'), `
    <div class="ligne-champs">
      <div class="champ"><label for="dLibelle">${ech(t('common.label'))}</label><input id="dLibelle" maxlength="60" value="${ech(d.libelle)}"></div>
      <div class="champ"><label for="dMontant">${ech(t('common.amount'))}</label><input id="dMontant" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(d.montant)}"></div>
    </div>
    <div class="ligne-champs">
      <div class="champ"><label for="dCategorie">${ech(t('common.category'))}</label><select id="dCategorie">${optionsCategorie(d.categorie)}</select></div>
      <div class="champ"><label for="dDate">${ech(t('common.date'))}</label><input id="dDate" type="date" value="${ech(d.date)}" max="${aujourdhui}"></div>
    </div>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  const q = (s) => fond.querySelector(s);
  q('#dLibelle').addEventListener('input', () => {
    const propose = deviner(q('#dLibelle').value);
    if (propose.categorie !== 'autre') q('#dCategorie').value = propose.categorie;
  });

  q('[data-valider]').onclick = async (e) => {
    const libelle = nettoyerLibelle(q('#dLibelle').value);
    const montant = montantValide(q('#dMontant').value);
    const date = q('#dDate').value;
    if (!libelle) return toast(t('common.labelRequired'), 'ko');
    if (montant === null || montant === 0) return toast(t('common.invalidAmount'), 'ko');
    if (!date) return toast(t('common.invalidAmount'), 'ko');

    const donnees = { libelle, montant, categorie: q('#dCategorie').value, date };
    e.target.disabled = true;
    const error = await ecrire('depenses', donnees, depense?.id);
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');

    fermerModale();
    toast(t('common.saved'));
    if (date.slice(0, 7) !== etat.mois) etat.mois = date.slice(0, 7);
    await rafraichir();
  };
}

function ouvrirRevenu(revenu) {
  const r = revenu || { libelle: '', montant: '', type: 'salaire', recurrent: true, mois: etat.mois + '-01', actif: true };

  const fond = ouvrirModale(revenu ? t('prof.editIncomeTitle') : t('prof.newIncomeTitle'), `
    <div class="ligne-champs">
      <div class="champ"><label for="vLibelle">${ech(t('common.label'))}</label><input id="vLibelle" maxlength="60" value="${ech(r.libelle)}"></div>
      <div class="champ"><label for="vMontant">${ech(t('common.amount'))}</label><input id="vMontant" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(r.montant)}"></div>
    </div>
    <div class="ligne-champs">
      <div class="champ"><label for="vType">${ech(t('common.nature'))}</label><select id="vType">${optionsTypeRevenu(r.type)}</select></div>
      <div class="champ"><label for="vRecurrent">${ech(t('prof.frequency'))}</label>
        <select id="vRecurrent"><option value="1" ${r.recurrent ? 'selected' : ''}>${ech(t('prof.recurring'))}</option><option value="0" ${r.recurrent ? '' : 'selected'}>${ech(t('prof.oneOff'))}</option></select>
      </div>
    </div>
    <div class="champ" id="blocMois" ${r.recurrent ? 'hidden' : ''}>
      <label for="vMois">${ech(t('prof.monthConcerned'))}</label>
      <input id="vMois" type="month" value="${ech((r.mois || etat.mois + '-01').slice(0, 7))}">
    </div>
    <label class="case" style="margin-bottom:16px"><input type="checkbox" id="vActif" ${r.actif ? 'checked' : ''}><span>${ech(t('prof.activeIncome'))}</span></label>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  const q = (s) => fond.querySelector(s);
  q('#vRecurrent').addEventListener('change', () => { q('#blocMois').hidden = q('#vRecurrent').value === '1'; });

  q('[data-valider]').onclick = async (e) => {
    const libelle = nettoyerLibelle(q('#vLibelle').value);
    const montant = montantValide(q('#vMontant').value);
    if (!libelle) return toast(t('common.labelRequired'), 'ko');
    if (montant === null || montant === 0) return toast(t('common.invalidAmount'), 'ko');

    const recurrent = q('#vRecurrent').value === '1';
    const donnees = {
      libelle, montant, type: q('#vType').value, recurrent,
      mois: recurrent ? null : `${q('#vMois').value}-01`,
      actif: q('#vActif').checked
    };

    e.target.disabled = true;
    const error = await ecrire('revenus', donnees, revenu?.id);
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');

    fermerModale();
    toast(t('common.saved'));
    await rafraichir();
  };
}

function ouvrirMouvement(mouvement) {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const m = mouvement || { libelle: '', montant: '', sens: 'depot', date: etat.mois === moisCourant() ? aujourdhui : etat.mois + '-15' };

  const fond = ouvrirModale(t('sav.movementTitle'), `
    <div class="ligne-champs">
      <div class="champ"><label for="eLibelle">${ech(t('common.label'))}</label><input id="eLibelle" maxlength="60" value="${ech(m.libelle || '')}"></div>
      <div class="champ"><label for="eMontant">${ech(t('common.amount'))}</label><input id="eMontant" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(m.montant)}"></div>
    </div>
    <div class="ligne-champs">
      <div class="champ"><label for="eSens">${ech(t('sav.type'))}</label>
        <select id="eSens">
          <option value="depot" ${m.sens === 'depot' ? 'selected' : ''}>${ech(t('sav.deposit'))}</option>
          <option value="retrait" ${m.sens === 'retrait' ? 'selected' : ''}>${ech(t('sav.withdrawal'))}</option>
        </select>
      </div>
      <div class="champ"><label for="eDate">${ech(t('common.date'))}</label><input id="eDate" type="date" value="${ech(m.date)}"></div>
    </div>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  const q = (s) => fond.querySelector(s);
  q('[data-valider]').onclick = async (e) => {
    const montant = montantValide(q('#eMontant').value);
    if (montant === null || montant === 0) return toast(t('common.invalidAmount'), 'ko');

    const donnees = {
      libelle: nettoyerLibelle(q('#eLibelle').value) || null,
      montant, sens: q('#eSens').value, date: q('#eDate').value
    };

    e.target.disabled = true;
    const error = await ecrire('epargne_mouvements', donnees, mouvement?.id);
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');

    fermerModale();
    toast(t('common.saved'));
    await rafraichir();
  };
}

/* Corrige l'écart entre le solde calculé et le solde réel du compte :
   intérêts versés, retrait oublié, erreur de saisie. L'écart devient un
   mouvement daté, jamais une réécriture de l'historique. */
function ouvrirCorrectionSolde() {
  const { total } = etatEpargne();
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const dateDefaut = etat.mois === moisCourant() ? aujourdhui : `${etat.mois}-15`;

  const fond = ouvrirModale(t('sav.adjustTitle'), `
    <div class="kpi" style="margin-bottom:16px">
      <p class="label">${ech(t('sav.adjustCurrent'))}</p>
      <div class="kpi-valeur">${ech(euro(total))}</div>
    </div>
    <div class="ligne-champs">
      <div class="champ">
        <label for="cReel">${ech(t('sav.adjustReal'))}</label>
        <input id="cReel" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(total)}">
      </div>
      <div class="champ"><label for="cDate">${ech(t('common.date'))}</label><input id="cDate" type="date" value="${ech(dateDefaut)}"></div>
    </div>
    <p class="aide" id="cEcart" style="min-height:20px"></p>
    <p class="aide">${ech(t('sav.adjustHelp'))}</p>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  const q = (sel) => fond.querySelector(sel);

  const ecartCourant = () => {
    const reel = montantValide(q('#cReel').value);
    if (reel === null) return null;
    return Math.round((reel - total) * 100) / 100;
  };

  const afficherEcart = () => {
    const ecart = ecartCourant();
    const zone = q('#cEcart');
    if (ecart === null) { zone.textContent = t('common.invalidAmount'); return; }
    if (Math.abs(ecart) < 0.01) { zone.textContent = t('sav.adjustNone'); zone.style.color = 'var(--ardoise)'; return; }
    zone.textContent = t('sav.adjustGap', { m: (ecart > 0 ? '+ ' : '- ') + euro(Math.abs(ecart)) });
    zone.style.color = ecart > 0 ? 'var(--menthe)' : 'var(--corail)';
  };

  q('#cReel').addEventListener('input', afficherEcart);
  afficherEcart();

  q('[data-valider]').onclick = async (e) => {
    const ecart = ecartCourant();
    if (ecart === null) return toast(t('common.invalidAmount'), 'ko');
    if (Math.abs(ecart) < 0.01) { fermerModale(); return toast(t('sav.adjustNone'), 'neutre'); }

    const donnees = {
      libelle: ecart > 0 ? t('sav.adjustGain') : t('sav.adjustLoss'),
      montant: Math.abs(ecart),
      sens: ecart > 0 ? 'depot' : 'retrait',
      date: q('#cDate').value || aujourdhui
    };

    e.target.disabled = true;
    const error = await ecrire('epargne_mouvements', donnees);
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');

    fermerModale();
    toast(t('sav.adjustDone'));
    await rafraichir();
  };
}

function ouvrirSoldeInitial() {
  const fond = ouvrirModale(t('sav.initial'), `
    <div class="champ">
      <label for="sInitial">${ech(t('sav.initial'))}</label>
      <input id="sInitial" type="number" step="0.01" min="0" inputmode="decimal" value="${ech(etat.profil.epargne_initiale || 0)}">
    </div>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  fond.querySelector('[data-valider]').onclick = async (e) => {
    const montant = montantValide(fond.querySelector('#sInitial').value);
    if (montant === null) return toast(t('common.invalidAmount'), 'ko');
    e.target.disabled = true;
    const { error } = await sb.from('profiles').update({ epargne_initiale: montant }).eq('id', uid());
    e.target.disabled = false;
    if (error) console.error(error);
    if (error) return toast(messageErreur(error), 'ko');
    fermerModale();
    toast(t('common.saved'));
    await rafraichir();
  };
}

function ouvrirMotDePasse() {
  const fond = ouvrirModale(t('prof.changePassword'), `
    <div class="champ">
      <label for="mNouveau">${ech(t('prof.newPassword'))}</label>
      <input id="mNouveau" type="password" autocomplete="new-password" minlength="10" maxlength="72">
      <p class="aide">${ech(t('prof.passwordHelp'))}</p>
    </div>
    <div class="onb-actions">
      <button class="btn btn-secondaire" data-fermer>${ech(t('common.cancel'))}</button>
      <button class="btn btn-principal" data-valider>${ech(t('common.save'))}</button>
    </div>`);

  fond.querySelector('[data-valider]').onclick = async (e) => {
    const valeur = fond.querySelector('#mNouveau').value;
    if (valeur.length < 10 || !/[a-zA-Z]/.test(valeur) || !/\d/.test(valeur)) return toast(t('prof.passwordWeak'), 'ko');
    e.target.disabled = true;
    const { error } = await sb.auth.updateUser({ password: valeur });
    e.target.disabled = false;
    if (error) return toast(messageErreur(error), 'ko');
    fermerModale();
    toast(t('prof.passwordUpdated'));
  };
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
