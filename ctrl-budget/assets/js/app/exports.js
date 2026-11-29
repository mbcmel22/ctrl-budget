/* Exports CSV et suppression du compte. */
import { sb } from '../supabase.js';
import { confirmer, toast } from '../ui.js';
import { t } from '../i18n.js';
import {
  telechargerCSV, versCSV, libelleNature, categorie, libelleTypeRevenu
} from '../helpers.js';
import { etat } from './etat.js';

/* ====================== Exports ====================== */

export function exporter(quoi) {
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

export async function supprimerCompte() {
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
