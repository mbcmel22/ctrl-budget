/* Fenêtres de saisie : charge, dépense, revenu, mouvement d'épargne. */
import { messageErreur } from '../../supabase.js';
import { ouvrirModale, ech, toast, fermerModale, erreurChamp } from '../../ui.js';
import { t } from '../../i18n.js';
import {
  libelleMois, deviner, nettoyerLibelle, montantValide, moisCourant
} from '../../helpers.js';
import { ecrire, derniereLigneEcrite, etat, rafraichir } from '../etat.js';
import { optionsNature, optionsCategorie, optionsTypeRevenu } from '../gabarits.js';

/* ====================== Formulaires ====================== */

export function ouvrirCharge(charge) {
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
    if (!libelle) return erreurChamp(q('#fLibelle'), t('common.labelRequired'));
    if (montant === null) return erreurChamp(q('#fMontant'), t('common.invalidAmount'));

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

export function ouvrirDepense(depense) {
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
    if (!libelle) return erreurChamp(q('#dLibelle'), t('common.labelRequired'));
    if (montant === null || montant === 0) return erreurChamp(q('#dMontant'), t('common.invalidAmount'));
    if (!date) return erreurChamp(q('#dDate'), t('common.invalidAmount'));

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

export function ouvrirRevenu(revenu) {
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
    if (!libelle) return erreurChamp(q('#vLibelle'), t('common.labelRequired'));
    if (montant === null || montant === 0) return erreurChamp(q('#vMontant'), t('common.invalidAmount'));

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

export function ouvrirMouvement(mouvement) {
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
    if (montant === null || montant === 0) return erreurChamp(q('#eMontant'), t('common.invalidAmount'));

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
