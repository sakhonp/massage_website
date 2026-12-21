import { Abonnement, BonCadeau, Facture, Reservation } from '@prisma/client';
import { DateTime } from 'luxon';
import { euros } from '../common/money';
import { formatLocal } from '../common/time';

export interface EmailRendu {
  sujet: string;
  texte: string;
  html: string;
}

export interface Contexte {
  cabinetNom: string;
  cabinetAdresse: string;
  cabinetEmail?: string;
  cabinetTelephone?: string;
  frontendUrl: string;
  zone: string;
}

/** Identifiant du logo joint aux emails (pièce jointe inline, voir EmailSenderService). */
export const LOGO_CID = 'logo@salon';

const COULEUR = '#2c4d63';
const FOND = '#f3f6f8';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

interface Contenu {
  sujet: string;
  titre: string;
  salutation: string;
  paragraphes: string[];
  /** Encadré mis en avant : [libellé, valeur] */
  encadre?: Array<[string, string]>;
  /** Grande valeur mise en avant (ex. code cadeau). */
  enAvant?: { libelle: string; valeur: string };
  citation?: string;
  bouton?: { texte: string; url: string };
  note?: string;
}

/**
 * Mise en page commune : en-tête avec logo, contenu, pied de page avec les
 * coordonnées du salon. Tableaux et styles en ligne : seul format fiable
 * dans les clients mail (Gmail, Outlook, Apple Mail).
 */
function rendu(c: Contexte, x: Contenu): EmailRendu {
  const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b2b2b">${esc(t)}</p>`;
  const encadre = x.encadre?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${FOND};border-radius:10px;margin:6px 0 20px">
        ${x.encadre
          .map(
            ([k, v]) => `<tr>
              <td style="padding:9px 18px;font-size:13px;color:#6b7280;width:42%">${esc(k)}</td>
              <td style="padding:9px 18px;font-size:14px;color:#2b2b2b;font-weight:bold">${esc(v)}</td>
            </tr>`,
          )
          .join('')}
      </table>`
    : '';
  const enAvant = x.enAvant
    ? `<div style="text-align:center;margin:8px 0 22px">
        <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#6b7280;margin-bottom:8px">${esc(x.enAvant.libelle)}</div>
        <div style="display:inline-block;border:2px dashed ${COULEUR};border-radius:10px;padding:14px 26px;font-family:'Courier New',monospace;font-size:24px;font-weight:bold;letter-spacing:3px;color:${COULEUR}">${esc(x.enAvant.valeur)}</div>
      </div>`
    : '';
  const citation = x.citation
    ? `<blockquote style="margin:0 0 20px;padding:12px 18px;border-left:3px solid ${COULEUR};background:${FOND};font-style:italic;color:#2b2b2b;font-size:15px">«&nbsp;${esc(x.citation)}&nbsp;»</blockquote>`
    : '';
  const bouton = x.bouton
    ? `<div style="text-align:center;margin:8px 0 22px">
        <a href="${esc(x.bouton.url)}" style="display:inline-block;background:${COULEUR};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:13px 28px;border-radius:24px">${esc(x.bouton.texte)}</a>
      </div>`
    : '';
  const contact = [c.cabinetAdresse, c.cabinetTelephone, c.cabinetEmail].filter(Boolean).map((s) => esc(s!)).join(' &nbsp;•&nbsp; ');

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(x.sujet)}</title></head>
<body style="margin:0;padding:0;background:#eef1f4">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef1f4;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Helvetica,Arial,sans-serif">
        <tr><td style="height:5px;background:${COULEUR}"></td></tr>
        <tr><td align="center" style="padding:26px 30px 6px">
          <img src="cid:${LOGO_CID}" alt="" width="72" style="display:block;width:72px;height:auto;border:0">
          <div style="margin-top:8px;font-size:20px;font-weight:bold;letter-spacing:0.5px;color:${COULEUR}">${esc(c.cabinetNom)}</div>
        </td></tr>
        <tr><td style="padding:16px 34px 8px">
          <h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:${COULEUR};text-align:center">${esc(x.titre)}</h1>
          ${p(x.salutation)}
          ${x.paragraphes.map(p).join('')}
          ${citation}${enAvant}${encadre}${bouton}
          ${x.note ? `<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#6b7280">${esc(x.note)}</p>` : ''}
          <p style="margin:18px 0 0;font-size:15px;color:#2b2b2b">À très bientôt,<br><strong>${esc(c.cabinetNom)}</strong></p>
        </td></tr>
        <tr><td style="padding:22px 34px 26px">
          <div style="border-top:1px solid #d9e1e7;padding-top:14px;font-size:12px;line-height:1.6;color:#8a94a0;text-align:center">
            ${esc(c.cabinetNom)}${contact ? `<br>${contact}` : ''}<br>
            <a href="${esc(c.frontendUrl)}" style="color:${COULEUR}">${esc(c.frontendUrl.replace(/^https?:\/\//, ''))}</a>
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  // Version texte (clients mail sans HTML, et meilleure délivrabilité).
  const texte = [
    x.titre,
    '',
    x.salutation,
    '',
    ...x.paragraphes.flatMap((t) => [t, '']),
    ...(x.citation ? [`« ${x.citation} »`, ''] : []),
    ...(x.enAvant ? [`${x.enAvant.libelle} : ${x.enAvant.valeur}`, ''] : []),
    ...(x.encadre ?? []).map(([k, v]) => `${k} : ${v}`),
    ...(x.encadre?.length ? [''] : []),
    ...(x.bouton ? [`${x.bouton.texte} : ${x.bouton.url}`, ''] : []),
    ...(x.note ? [x.note, ''] : []),
    'À très bientôt,',
    c.cabinetNom,
    [c.cabinetAdresse, c.cabinetTelephone, c.cabinetEmail].filter(Boolean).join(' - '),
  ].join('\n');

  return { sujet: x.sujet, texte, html };
}

const lienGestion = (c: Contexte) => `${c.frontendUrl}/modifier-reservation`;
const dateCourte = (d: Date, zone: string) => DateTime.fromJSDate(d, { zone }).toFormat('dd/LL/yyyy');
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** 90 → "1 h 30", 60 → "1 h", 30 → "30 min" */
export function heures(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

function reglement(r: Reservation): string {
  if (r.minutesAbonnement > 0) {
    return r.statut === 'PAYE'
      ? `Abonnement (${heures(r.minutesAbonnement)} déduite${r.minutesAbonnement > 60 ? 's' : ''})`
      : `Abonnement (${heures(r.minutesAbonnement)}, déduite${r.minutesAbonnement > 60 ? 's' : ''} après la séance)`;
  }
  // Passage pour l'achat d'un bon cadeau : rien à payer pour le rendez-vous lui-même.
  if (r.prixTTCCents === 0 && r.montantBonCents === 0) return r.statut === 'PAYE' ? 'Passage effectué' : 'Montant de votre bon cadeau, à régler au salon';
  if (r.statut === 'PAYE') return r.montantBonCents > 0 ? `Réglé par bon cadeau (${euros(r.montantBonCents)})` : 'Réglé';
  const bon = r.montantBonCents > 0 ? ` (bon cadeau déduit : ${euros(r.montantBonCents)})` : '';
  return `${euros(r.resteAPayerCents)} à régler au salon${bon}`;
}

export function reservationConfirmee(r: Reservation, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Rendez-vous confirmé - ${r.reference}`,
    titre: 'Votre rendez-vous est confirmé',
    salutation: `Bonjour ${r.contactNom},`,
    paragraphes: ['Merci pour votre réservation, nous avons hâte de vous accueillir.'],
    encadre: [
      ['Soin', r.soinNom],
      ['Date', majuscule(formatLocal(r.debut, c.zone))],
      ...(c.cabinetAdresse ? ([['Adresse', c.cabinetAdresse]] as Array<[string, string]>) : []),
      ['Règlement', reglement(r)],
      ['Référence', r.reference],
    ],
    bouton: { texte: 'Gérer mon rendez-vous', url: lienGestion(c) },
    note: "Pour déplacer ou annuler, munissez-vous de votre référence et de cette adresse e-mail. Modification et annulation gratuites jusqu'à 24 heures avant le rendez-vous.",
  });
}

export function reservationDeplacee(r: Reservation, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Rendez-vous déplacé - ${r.reference}`,
    titre: 'Votre rendez-vous a été déplacé',
    salutation: `Bonjour ${r.contactNom},`,
    paragraphes: ['Le changement a bien été pris en compte. Voici votre nouveau rendez-vous :'],
    encadre: [
      ['Soin', r.soinNom],
      ['Nouvelle date', majuscule(formatLocal(r.debut, c.zone))],
      ['Référence', r.reference],
    ],
    bouton: { texte: 'Gérer mon rendez-vous', url: lienGestion(c) },
  });
}

export function reservationAnnulee(r: Reservation, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Rendez-vous annulé - ${r.reference}`,
    titre: 'Votre rendez-vous est annulé',
    salutation: `Bonjour ${r.contactNom},`,
    paragraphes: [
      `Votre rendez-vous « ${r.soinNom} » du ${formatLocal(r.debut, c.zone)} a bien été annulé.`,
      ...(r.minutesAbonnement > 0 ? [`Les ${heures(r.minutesAbonnement)} ont été recréditées sur votre abonnement.`] : []),
      'Nous serons ravis de vous accueillir une prochaine fois.',
    ],
    bouton: { texte: 'Réserver un nouveau soin', url: c.frontendUrl },
  });
}

export function bonCadeauDestinataire(b: BonCadeau, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `${b.acheteurNom} vous offre un bon cadeau - ${c.cabinetNom}`,
    titre: 'Vous avez reçu un bon cadeau',
    salutation: `Bonjour ${b.destinataireNom},`,
    paragraphes: [`${b.acheteurNom} vous offre un moment de détente chez ${c.cabinetNom}, d'une valeur de ${euros(b.montantInitialCents)}.`],
    citation: b.message ?? undefined,
    enAvant: { libelle: 'Votre code cadeau', valeur: b.code ?? '' },
    encadre: [
      ['Valeur', euros(b.montantInitialCents)],
      ['Valable jusqu’au', b.dateExpiration ? dateCourte(b.dateExpiration, c.zone) : ''],
      ['Utilisable sur', 'Tous les soins, en une ou plusieurs fois'],
    ],
    bouton: { texte: 'Réserver mon soin', url: c.frontendUrl },
    note: "Saisissez ce code dans la rubrique « Bon cadeau » lors de votre réservation. Gardez-le confidentiel : il vaut de l'argent.",
  });
}

export function facture(f: Facture, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Votre facture ${f.numero} - ${c.cabinetNom}`,
    titre: 'Merci pour votre règlement',
    salutation: `Bonjour ${f.clientNom},`,
    paragraphes: ['Nous confirmons la bonne réception de votre paiement. Votre facture est jointe à cet e-mail au format PDF.'],
    encadre: [
      ['Facture', f.numero],
      ['Objet', f.libelle],
      ['Montant', euros(f.montantTTCCents)],
      ['Date', dateCourte(f.createdAt, c.zone)],
    ],
  });
}

export function abonnementDemande(a: Abonnement, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Votre demande d'abonnement ${a.reference} - ${c.cabinetNom}`,
    titre: "Votre demande d'abonnement est enregistrée",
    salutation: `Bonjour ${a.titulaireNom},`,
    paragraphes: [
      `Merci pour votre confiance ! Votre abonnement « ${a.formuleNom} » vous donne ${heures(a.minutesTotal)} de massages au choix pendant un an.`,
      "Il sera activé dès son règlement au salon, par carte bancaire ou en espèces. La période d'un an démarre à ce moment-là.",
    ],
    encadre: [
      ['Formule', `${a.formuleNom} de massages`],
      ['Montant à régler au salon', euros(a.prixTTCCents)],
      ['Référence', a.reference],
      ...(c.cabinetAdresse ? ([['Adresse', c.cabinetAdresse]] as Array<[string, string]>) : []),
    ],
  });
}

export function abonnementActive(a: Abonnement, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Votre abonnement est actif - ${a.reference}`,
    titre: 'Votre abonnement est actif',
    salutation: `Bonjour ${a.titulaireNom},`,
    paragraphes: [
      'Votre règlement a bien été reçu : vous pouvez dès maintenant réserver vos soins avec votre abonnement.',
      "Au moment de réserver, choisissez « Abonnement » et indiquez votre référence avec l'adresse e-mail de l'abonnement : la durée du soin est réservée sur vos heures, puis déduite une fois la séance effectuée.",
    ],
    enAvant: { libelle: "Votre référence d'abonnement", valeur: a.reference },
    encadre: [
      ['Formule', `${a.formuleNom} de massages`],
      ['Heures disponibles', heures(a.minutesRestantes)],
      ['Valable jusqu’au', a.dateExpiration ? dateCourte(a.dateExpiration, c.zone) : ''],
    ],
    bouton: { texte: 'Réserver un soin', url: c.frontendUrl },
    note: "Abonnement nominatif, utilisable uniquement avec cette adresse e-mail. Votre solde est consultable à tout moment sur la page Abonnement du site.",
  });
}

// ─── Alertes de sécurité (espace praticien) ─────────────────────────────────

export interface InfosAlerte {
  compte: string;
  ip: string;
  userAgent?: string;
  date: string;
}

const dateHeure = (iso: string, zone: string) => DateTime.fromISO(iso, { zone }).setLocale('fr').toFormat("dd/LL/yyyy 'à' HH:mm");

export function alerteSecurite(a: InfosAlerte, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Alerte sécurité : compte verrouillé - ${c.cabinetNom}`,
    titre: 'Tentatives de connexion bloquées',
    salutation: 'Bonjour,',
    paragraphes: [
      `Plusieurs tentatives de connexion à l'espace praticien ont échoué sur le compte ${a.compte}. Par sécurité, le compte est verrouillé pendant quelques minutes.`,
      "Si c'était vous (mot de passe oublié, code erroné), aucune action n'est nécessaire.",
      "Si ce n'était pas vous, quelqu'un essaie d'accéder à l'espace praticien : changez le mot de passe du compte et vérifiez que la double authentification est bien active.",
    ],
    encadre: [
      ['Compte', a.compte],
      ['Date', dateHeure(a.date, c.zone)],
      ['Adresse IP', a.ip],
      ['Navigateur', a.userAgent ?? 'inconnu'],
    ],
  });
}

export function alerteConnexion(a: InfosAlerte, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Nouvelle connexion à l'espace praticien - ${c.cabinetNom}`,
    titre: 'Nouvelle connexion détectée',
    salutation: 'Bonjour,',
    paragraphes: [
      `Une connexion à l'espace praticien vient d'avoir lieu sur le compte ${a.compte}, depuis une adresse jamais utilisée auparavant.`,
      "Si c'était vous (nouveau téléphone, autre réseau Wi-Fi…), vous pouvez ignorer cet email.",
      "Sinon, changez immédiatement le mot de passe : quelqu'un dispose de vos identifiants et de votre code de double authentification.",
    ],
    encadre: [
      ['Compte', a.compte],
      ['Date', dateHeure(a.date, c.zone)],
      ['Adresse IP', a.ip],
      ['Navigateur', a.userAgent ?? 'inconnu'],
    ],
  });
}

// ─── Notifications au praticien ─────────────────────────────────────────────

const TITRES_RESA: Record<string, [string, string]> = {
  NOUVELLE: ['Nouvelle réservation', 'Nouvelle réservation'],
  DEPLACEE: ['Rendez-vous déplacé', 'RDV déplacé'],
  ANNULEE: ['Rendez-vous annulé', 'RDV annulé'],
};

export function praticienReservation(r: Reservation & { client: { email: string } }, evenement: string, c: Contexte): EmailRendu {
  const [titre, court] = TITRES_RESA[evenement] ?? TITRES_RESA.NOUVELLE;
  const quand = majuscule(formatLocal(r.debut, c.zone));
  return rendu(c, {
    sujet: `${court} : ${r.contactNom} - ${quand}`,
    titre,
    salutation: 'Bonjour,',
    paragraphes: [
      evenement === 'ANNULEE'
        ? 'Le créneau est de nouveau libre dans le planning.'
        : evenement === 'DEPLACEE'
          ? 'Le client a déplacé son rendez-vous. Voici le nouvel horaire :'
          : 'Un client vient de réserver :',
    ],
    encadre: [
      ['Client', r.contactNom],
      ['Téléphone', r.contactTelephone],
      ['E-mail', r.client.email],
      ['Soin', r.soinNom],
      ['Date', quand],
      ...(evenement === 'ANNULEE' ? [] : ([['Règlement', reglement(r)]] as Array<[string, string]>)),
      ['Référence', r.reference],
    ],
    bouton: { texte: "Ouvrir l'espace praticien", url: `${c.frontendUrl}/log` },
  });
}

export function praticienAbonnement(a: Abonnement & { client: { email: string } }, c: Contexte): EmailRendu {
  return rendu(c, {
    sujet: `Nouvelle demande d'abonnement : ${a.titulaireNom} - ${a.formuleNom}`,
    titre: "Nouvelle demande d'abonnement",
    salutation: 'Bonjour,',
    paragraphes: ["Un client souhaite souscrire un abonnement. Il sera à activer dans l'espace praticien au moment de l'encaissement au salon."],
    encadre: [
      ['Client', a.titulaireNom],
      ['Téléphone', a.titulaireTelephone],
      ['E-mail', a.client.email],
      ['Formule', `${a.formuleNom} - ${euros(a.prixTTCCents)}`],
      ['Référence', a.reference],
    ],
    bouton: { texte: "Ouvrir l'espace praticien", url: `${c.frontendUrl}/log` },
  });
}
