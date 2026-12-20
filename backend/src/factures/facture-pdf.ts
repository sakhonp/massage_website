import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { Facture, MoyenPaiement } from '@prisma/client';
import { DateTime } from 'luxon';
import { tauxLisible } from '../common/money';

export interface EmetteurFacture {
  nom: string;
  adresse: string;
  siret: string;
  tvaIntra?: string;
  email?: string;
  telephone?: string;
  timezone: string;
  /** Chemin d'un logo PNG/JPG. Par défaut : assets/logo.png du backend. */
  logoPath?: string;
}

export type FactureAvecPaiement = Facture & { paiement?: { moyen: MoyenPaiement } | null };

const COULEUR = '#2c4d63'; // bleu du logo
const TEXTE = '#2b2b2b';
const GRIS = '#6b7280';
const FOND = '#f3f6f8';
const LIGNE = '#d9e1e7';

const MOYENS: Record<MoyenPaiement, string> = {
  CARTE_STRIPE: 'carte bancaire (paiement en ligne sécurisé)',
  SUR_PLACE: 'au salon',
  BON_CADEAU: 'bon cadeau',
  ABONNEMENT: 'abonnement',
};

/** « Thaï traditionnel - 1 h 30 - réservation RES-482910 » → titre + référence. */
export function decouperLibelle(libelle: string): { titre: string; reference: string | null } {
  const m = /\b((?:RES|ABO|BON)-[A-Z0-9]+)\s*$/.exec(libelle);
  if (!m) return { titre: libelle, reference: null };
  const titre = libelle
    .slice(0, m.index)
    .replace(/\s*-\s*(réservation)?\s*$/i, '')
    .trim();
  return { titre: titre || libelle, reference: m[1] };
}

/** Montant pour le PDF : les polices standard ne connaissent pas l'espace fine insécable. */
function eur(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }).replace(/ /g, ' ');
}

export function logoParDefaut(): string | undefined {
  const candidats = [join(process.cwd(), 'assets', 'logo.png'), join(__dirname, '..', '..', 'assets', 'logo.png'), join(__dirname, '..', '..', '..', 'assets', 'logo.png')];
  return candidats.find((p) => existsSync(p));
}

/**
 * Génère le PDF d'une facture à partir des données figées en base.
 * Les factures sont immuables : le PDF est régénéré à la demande, à l'identique.
 */
export function genererFacturePdf(f: FactureAvecPaiement, emetteur: EmetteurFacture): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Facture ${f.numero}`, Author: emetteur.nom } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const gauche = 50;
    const droite = doc.page.width - 50;
    const largeur = droite - gauche;
    const date = DateTime.fromJSDate(f.createdAt, { zone: emetteur.timezone }).setLocale('fr');

    // ── Bandeau supérieur ─────────────────────────────────────────────────
    doc.rect(0, 0, doc.page.width, 6).fill(COULEUR);

    const logo = emetteur.logoPath ?? logoParDefaut();
    // Emblème (éléphant) + nom du salon en texte : le nom suit CABINET_NOM sans refaire d'image.
    if (logo) {
      doc.image(logo, gauche, 34, { fit: [64, 46] });
      doc.font('Helvetica-Bold').fontSize(17).fillColor(COULEUR).text(emetteur.nom, gauche + 74, 50, { width: largeur / 2 - 74 });
    } else {
      doc.font('Helvetica-Bold').fontSize(22).fillColor(COULEUR).text(emetteur.nom, gauche, 50);
    }

    doc.font('Helvetica-Bold').fontSize(26).fillColor(COULEUR).text('FACTURE', gauche, 38, { width: largeur, align: 'right' });
    doc.font('Helvetica').fontSize(10).fillColor(TEXTE);
    doc.text(`N° ${f.numero}`, gauche, 72, { width: largeur, align: 'right' });
    doc.fillColor(GRIS).text(`Date : ${date.toFormat('dd/LL/yyyy')}`, { width: largeur, align: 'right' });

    // Badge « PAYÉE »
    const badgeL = 62;
    doc.roundedRect(droite - badgeL, 104, badgeL, 18, 9).fill(COULEUR);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff').text('PAYÉE', droite - badgeL, 109.5, { width: badgeL, align: 'center', characterSpacing: 1 });

    // ── Émetteur / client ────────────────────────────────────────────────
    const yBlocs = 150;
    const colL = largeur / 2 - 10;

    doc.font('Helvetica-Bold').fontSize(8).fillColor(GRIS).text('ÉMETTEUR', gauche, yBlocs, { characterSpacing: 1 });
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TEXTE).text(emetteur.nom, gauche, yBlocs + 14, { width: colL });
    doc.font('Helvetica').fontSize(9.5).fillColor(TEXTE);
    if (emetteur.adresse) doc.text(emetteur.adresse, { width: colL });
    if (emetteur.siret) doc.text(`SIRET : ${emetteur.siret}`, { width: colL });
    if (emetteur.tvaIntra && f.tauxTvaBps > 0) doc.text(`N° TVA : ${emetteur.tvaIntra}`, { width: colL });
    if (emetteur.email) doc.text(emetteur.email, { width: colL });
    if (emetteur.telephone) doc.text(emetteur.telephone, { width: colL });
    const finEmetteur = doc.y;

    const xClient = gauche + largeur / 2 + 10;
    const hClient = 62;
    doc.roundedRect(xClient, yBlocs - 8, colL, hClient, 6).fill(FOND);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(GRIS).text('FACTURÉ À', xClient + 14, yBlocs, { characterSpacing: 1 });
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TEXTE).text(f.clientNom, xClient + 14, yBlocs + 14, { width: colL - 28 });
    doc.font('Helvetica').fontSize(9.5).text(f.clientEmail, { width: colL - 28 });

    // ── Tableau des prestations ──────────────────────────────────────────
    let y = Math.max(finEmetteur, yBlocs - 8 + hClient) + 30;
    const cols = { designation: gauche + 12, qte: gauche + 300, pu: gauche + 350, total: gauche + 420 };
    const wQte = 40;
    const wMontant = droite - 12 - cols.total;
    const wPu = cols.total - cols.pu - 10;

    doc.rect(gauche, y, largeur, 26).fill(COULEUR);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
    doc.text('DÉSIGNATION', cols.designation, y + 9);
    doc.text('QTÉ', cols.qte, y + 9, { width: wQte, align: 'center' });
    doc.text('PRIX UNIT.', cols.pu, y + 9, { width: wPu, align: 'right' });
    doc.text('MONTANT', cols.total, y + 9, { width: wMontant, align: 'right' });
    y += 26;

    const ligne = (designation: string, detail: string | null, qte: string, pu: string, montant: string) => {
      const hTexte = doc.font('Helvetica').fontSize(10).heightOfString(designation, { width: cols.qte - cols.designation - 10 });
      const h = Math.max(30, hTexte + (detail ? 14 : 0) + 16);
      doc.fillColor(TEXTE).font('Helvetica').fontSize(10).text(designation, cols.designation, y + 9, { width: cols.qte - cols.designation - 10 });
      if (detail) doc.fontSize(8.5).fillColor(GRIS).text(detail, cols.designation, doc.y + 1, { width: cols.qte - cols.designation - 10 });
      doc.fontSize(10).fillColor(TEXTE);
      doc.text(qte, cols.qte, y + 9, { width: wQte, align: 'center' });
      doc.text(pu, cols.pu, y + 9, { width: wPu, align: 'right' });
      doc.text(montant, cols.total, y + 9, { width: wMontant, align: 'right' });
      y += h;
      doc.moveTo(gauche, y).lineTo(droite, y).lineWidth(0.7).strokeColor(LIGNE).stroke();
    };

    const { titre, reference } = decouperLibelle(f.libelle);
    ligne(titre, reference ? `Référence : ${reference}` : null, '1', eur(f.prestationTTCCents), eur(f.prestationTTCCents));
    if (f.deductionBonCents > 0) {
      ligne('Réglé par bon cadeau', null, '1', `- ${eur(f.deductionBonCents)}`, `- ${eur(f.deductionBonCents)}`);
    }

    // ── Totaux ───────────────────────────────────────────────────────────
    y += 18;
    const xTot = gauche + largeur - 230;
    const wTot = 230;
    const total = (label: string, valeur: string, opts: { gras?: boolean; fond?: boolean } = {}) => {
      const h = opts.fond ? 30 : 20;
      if (opts.fond) doc.roundedRect(xTot, y, wTot, h, 5).fill(COULEUR);
      doc.font(opts.gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(opts.fond ? 11.5 : 10).fillColor(opts.fond ? '#ffffff' : TEXTE);
      const ty = y + (opts.fond ? 10 : 4);
      doc.text(label, xTot + 12, ty, { width: wTot / 2 });
      doc.text(valeur, xTot + wTot / 2, ty, { width: wTot / 2 - 12, align: 'right' });
      y += h + (opts.fond ? 0 : 2);
    };

    if (f.tauxTvaBps === 0) {
      total('Total HT', eur(f.montantHTCents));
      total('TVA', 'Non applicable');
      y += 4;
      total('Total payé', eur(f.montantTTCCents), { gras: true, fond: true });
    } else {
      total('Total HT', eur(f.montantHTCents));
      total(`TVA ${tauxLisible(f.tauxTvaBps)}`, eur(f.montantTVACents));
      y += 4;
      total('Total TTC payé', eur(f.montantTTCCents), { gras: true, fond: true });
    }

    // ── Règlement et mentions ────────────────────────────────────────────
    y += 26;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(GRIS).text('RÈGLEMENT', gauche, y, { characterSpacing: 1 });
    doc.font('Helvetica').fontSize(9.5).fillColor(TEXTE);
    const moyen = f.paiement ? MOYENS[f.paiement.moyen] : null;
    doc.text(`Payée le ${date.toFormat('dd/LL/yyyy')}${moyen ? `  •  Moyen de paiement : ${moyen}` : ''}`, gauche, y + 13, { width: largeur });
    if (f.mentionTva) doc.text(f.mentionTva, { width: largeur });

    // ── Pied de page ─────────────────────────────────────────────────────
    // Le pied de page est dans la marge basse : on la neutralise pour éviter un saut de page.
    doc.page.margins.bottom = 0;
    const yPied = doc.page.height - 70;
    doc.moveTo(gauche, yPied).lineTo(droite, yPied).lineWidth(0.7).strokeColor(LIGNE).stroke();
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COULEUR).text('Merci de votre confiance.', gauche, yPied + 12, { width: largeur, align: 'center' });
    const mentions = [emetteur.nom, emetteur.adresse, emetteur.siret ? `SIRET ${emetteur.siret}` : '', emetteur.email ?? ''].filter(Boolean).join('  •  ');
    doc.font('Helvetica').fontSize(8).fillColor(GRIS).text(mentions, gauche, yPied + 27, { width: largeur, align: 'center', lineBreak: false });

    doc.end();
  });
}
