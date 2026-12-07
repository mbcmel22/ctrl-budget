/* Écran Réglages. */
import { ech } from '../../ui.js';
import { t, LANGUES, langueCourante } from '../../i18n.js';
import { listeDevises } from '../../devises.js';
import { deviseCourante, libelleTypeRevenu, euro } from '../../helpers.js';
import { etat } from '../etat.js';
import { estInstallee, peutInstaller, surIphone } from '../../hors-ligne.js';
import { titrePage, videHtml } from '../gabarits.js';

/* ---------------------- Profil ---------------------- */

export function vueProfil() {
  return `
  ${titrePage(t('nav.profile'), t('prof.subtitle'))}

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h2>${ech(t('prof.account'))}</h2></div>
    <div class="ligne-item" style="border:none;padding-top:0">
      <span class="ligne-nom">${ech(etat.session.user.email)}<span class="ligne-meta">${ech(etat.profil.prenom ? t('prof.connectedAs', { n: etat.profil.prenom }) : t('prof.connected'))}</span></span>
      <span class="actions-ligne"><button class="btn btn-secondaire btn-sm" data-deconnexion>${ech(t('prof.logout'))}</button></span>
    </div>
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h2>${ech(t('prof.preferences'))}</h2></div>
    <div class="ligne-champs">
      <div class="champ">
        <label for="rgLangue">${ech(t('prof.language'))}</label>
        <select id="rgLangue">${Object.values(LANGUES).map((l) => `<option value="${l.code}" ${langueCourante() === l.code ? 'selected' : ''}>${ech(l.libelle)}</option>`).join('')}</select>
      </div>
      <div class="champ">
        <label for="rgDevise">${ech(t('prof.currency'))}</label>
        <select id="rgDevise">${listeDevises().map((d) => `<option value="${d.code}" ${deviseCourante() === d.code ? 'selected' : ''}>${ech(d.code)} · ${ech(d.nom)}</option>`).join('')}</select>
        <p class="aide">${ech(t('prof.currencyHelp'))}</p>
      </div>
    </div>
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre">
      <h2>${ech(t('prof.income'))}</h2>
      <button class="btn btn-principal btn-sm" data-nouveau-revenu>${ech(t('prof.newIncome'))}</button>
    </div>
    ${etat.revenus.length ? `<ul class="liste">${etat.revenus.map((r) => `
      <li class="ligne-item">
        <span class="ligne-nom">${ech(r.libelle)}<span class="ligne-meta">${ech(libelleTypeRevenu(r.type))} · ${ech(r.recurrent ? t('prof.recurring') : t('prof.oneOffOn', { m: (r.mois || '').slice(0, 7) }))}${r.actif ? '' : ' · ' + ech(t('prof.disabled'))}</span></span>
        <span class="ligne-montant">${ech(euro(r.montant))}</span>
        <span class="actions-ligne">
          <button class="icone-btn" data-modifier-revenu="${ech(r.id)}" aria-label="${ech(t('common.edit'))}">✎</button>
          <button class="icone-btn" data-supprimer-revenu="${ech(r.id)}" aria-label="${ech(t('common.delete'))}">🗑</button>
        </span>
      </li>`).join('')}</ul>` : videHtml(t('prof.noIncome'), t('prof.noIncomeHelp'))}
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h2>${ech(t('prof.card'))}</h2></div>
    <div class="ligne-champs">
      <div class="champ"><label for="rgPrenom">${ech(t('prof.firstName'))}</label><input id="rgPrenom" maxlength="40" value="${ech(etat.profil.prenom || '')}"></div>
      <div class="champ"><label for="rgObjectif">${ech(t('prof.savingsGoal'))}</label><input id="rgObjectif" type="number" step="0.01" min="0" value="${ech(etat.profil.objectif_epargne || 0)}"></div>
    </div>
    <button class="btn btn-secondaire" data-enregistrer-profil>${ech(t('common.save'))}</button>
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h2>${ech(t('prof.security'))}</h2></div>
    <p class="aide" style="margin-bottom:14px">${ech(t('prof.securityText'))}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-principal" data-changer-mdp>${ech(t('prof.changePassword'))}</button>
      <button class="btn btn-secondaire" data-deconnexion>${ech(t('prof.logout'))}</button>
    </div>
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h2>${ech(t('inst.title'))}</h2></div>
    ${estInstallee() ? `<p class="aide">${ech(t('inst.done'))}</p>` : `
    <p class="aide" style="margin-bottom:14px">${ech(t('inst.text'))}</p>
    ${peutInstaller() ? `<button class="btn btn-principal" data-installer>${ech(t('inst.button'))}</button>`
      : `<p class="aide">${ech(t(surIphone() ? 'inst.iphone' : 'inst.other'))}</p>`}`}
  </div>

  <div class="carte">
    <div class="carte-titre"><h2>${ech(t('prof.data'))}</h2></div>
    <p class="aide" style="margin-bottom:14px">${ech(t('prof.dataText'))}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-secondaire" data-export="tout">${ech(t('prof.exportAll'))}</button>
      <button class="btn btn-danger" data-supprimer-compte>${ech(t('prof.deleteAccount'))}</button>
    </div>
  </div>`;
}
