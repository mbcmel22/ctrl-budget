/* Fenêtres du compte : correction du solde, solde de départ, mot de passe. */
import { messageErreur, sb } from '../../supabase.js';
import { ouvrirModale, ech, toast, fermerModale, erreurChamp } from '../../ui.js';
import { t } from '../../i18n.js';
import { moisCourant, euro, montantValide } from '../../helpers.js';
import { etat, ecrire, rafraichir, uid } from '../etat.js';
import { etatEpargne } from '../vues/epargne.js';

export function ouvrirCorrectionSolde() {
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
    if (ecart === null) return erreurChamp(q('#cReel'), t('common.invalidAmount'));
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

export function ouvrirSoldeInitial() {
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
    if (montant === null) return erreurChamp(fond.querySelector('#sInitial'), t('common.invalidAmount'));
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

export function ouvrirMotDePasse() {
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
