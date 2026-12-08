import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { MoyenPaiement } from '@prisma/client';
import ExcelJS from 'exceljs';
import { DateTime } from 'luxon';
import PDFDocument from 'pdfkit';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { localDayBounds } from '../common/time';
import { decouperLibelle, logoParDefaut } from '../factures/facture-pdf';
import { PrismaService } from '../prisma/prisma.service';

export const LIBELLES_MOYENS: Record<MoyenPaiement, string> = {
  CARTE_STRIPE: 'Carte bancaire en ligne',
  SUR_PLACE: 'Au salon (CB / espèces)',
  BON_CADEAU: 'Bon cadeau',
  ABONNEMENT: 'Abonnement',
};

export interface LigneRecette {
  date: string; // JJ/MM/AAAA
  dateIso: string;
  numeroFacture: string;
  factureId: string;
  client: string;
  email: string;
  nature: string;
  reference: string | null;
  moyen: MoyenPaiement | null;
  moyenLibelle: string;
  montantCents: number;
}

const COULEUR = '#2c4d63';
const eur = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }).replace(/ /g, ' ');

/**
 * Livre des recettes : un encaissement par ligne, dans l'ordre chronologique
 * (date, n° de facture, client, nature, moyen de paiement, montant), comme
 * l'exige la tenue d'une micro-entreprise. Source : les factures, émises à
 * chaque encaissement réel (salon, en ligne, abonnements, bons cadeaux).
 */
@Injectable()
export class VentesService {
  constructor(private readonly prisma: PrismaService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  private periode(du: string, au: string) {
    const zone = this.config.cabinetTimezone;
    const start = localDayBounds(du, zone).start;
    const end = localDayBounds(au, zone).end;
    if (end <= start) throw new BadRequestException('Période invalide');
    if (end.getTime() - start.getTime() > 367 * 24 * 3600_000) throw new BadRequestException('Période limitée à un an');
    return { start, end };
  }

  async lignes(du: string, au: string) {
    const { start, end } = this.periode(du, au);
    const factures = await this.prisma.facture.findMany({
      where: { createdAt: { gte: start, lt: end } },
      orderBy: [{ annee: 'asc' }, { sequence: 'asc' }],
      include: { paiement: { select: { moyen: true } } },
    });
    const lignes: LigneRecette[] = factures.map((f) => {
      const { titre, reference } = decouperLibelle(f.libelle);
      const moyen = f.paiement?.moyen ?? null;
      return {
        date: DateTime.fromJSDate(f.createdAt, { zone: this.config.cabinetTimezone }).toFormat('dd/LL/yyyy'),
        dateIso: f.createdAt.toISOString(),
        numeroFacture: f.numero,
        factureId: f.id,
        client: f.clientNom,
        email: f.clientEmail,
        nature: titre,
        reference,
        moyen,
        moyenLibelle: moyen ? LIBELLES_MOYENS[moyen] : '',
        montantCents: f.montantTTCCents,
      };
    });
    const parMoyen = new Map<string, number>();
    for (const l of lignes) parMoyen.set(l.moyenLibelle, (parMoyen.get(l.moyenLibelle) ?? 0) + l.montantCents);
    return {
      du,
      au,
      lignes,
      totalCents: lignes.reduce((s, l) => s + l.montantCents, 0),
      nombre: lignes.length,
      parMoyen: [...parMoyen.entries()].map(([moyen, totalCents]) => ({ moyen, totalCents })),
    };
  }

  // ─── Export Excel ───────────────────────────────────────────────────────

  async excel(du: string, au: string): Promise<Buffer> {
    const v = await this.lignes(du, au);
    const wb = new ExcelJS.Workbook();
    wb.creator = this.config.cabinetNom;
    wb.created = new Date();
    const ws = wb.addWorksheet('Livre des recettes', { views: [{ state: 'frozen', ySplit: 5 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });

    ws.mergeCells('A1:G1');
    ws.getCell('A1').value = `Livre des recettes - ${this.config.cabinetNom}`;
    ws.getCell('A1').font = { size: 15, bold: true, color: { argb: 'FF2C4D63' } };
    ws.mergeCells('A2:G2');
    ws.getCell('A2').value = [this.config.cabinetSiret ? `SIRET ${this.config.cabinetSiret}` : '', this.config.cabinetAdresse].filter(Boolean).join(' - ');
    ws.mergeCells('A3:G3');
    ws.getCell('A3').value = `Période du ${fr(du)} au ${fr(au)} - ${v.nombre} encaissement${v.nombre > 1 ? 's' : ''}`;
    ws.getCell('A3').font = { italic: true, color: { argb: 'FF6B7280' } };

    ws.columns = [
      { key: 'date', width: 12 },
      { key: 'numero', width: 16 },
      { key: 'client', width: 24 },
      { key: 'nature', width: 38 },
      { key: 'reference', width: 14 },
      { key: 'moyen', width: 24 },
      { key: 'montant', width: 13 },
    ];
    const entete = ws.getRow(5);
    entete.values = ['Date', 'N° facture', 'Client', 'Nature de la prestation', 'Référence', 'Mode de règlement', 'Montant (€)'];
    entete.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    entete.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2C4D63' } };
      c.alignment = { vertical: 'middle' };
    });
    entete.height = 20;

    v.lignes.forEach((l, i) => {
      const row = ws.addRow({
        date: DateTime.fromISO(l.dateIso, { zone: this.config.cabinetTimezone }).startOf('day').toJSDate(),
        numero: l.numeroFacture,
        client: l.client,
        nature: l.nature,
        reference: l.reference ?? '',
        moyen: l.moyenLibelle,
        montant: l.montantCents / 100,
      });
      row.getCell('date').numFmt = 'dd/mm/yyyy';
      row.getCell('montant').numFmt = '#,##0.00 "€"';
      if (i % 2 === 1) row.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F6F8' } }));
    });
    ws.autoFilter = { from: 'A5', to: `G${5 + v.lignes.length}` };

    const premiere = 6;
    const derniere = 5 + v.lignes.length;
    const total = ws.addRow({ nature: 'TOTAL', montant: v.lignes.length ? { formula: `SUM(G${premiere}:G${derniere})`, result: v.totalCents / 100 } : 0 });
    total.font = { bold: true };
    total.getCell('montant').numFmt = '#,##0.00 "€"';
    total.getCell('nature').alignment = { horizontal: 'right' };

    const synth = wb.addWorksheet('Totaux par mode de règlement');
    synth.columns = [
      { header: 'Mode de règlement', key: 'moyen', width: 30 },
      { header: 'Montant (€)', key: 'montant', width: 15 },
    ];
    synth.getRow(1).font = { bold: true };
    for (const p of v.parMoyen) synth.addRow({ moyen: p.moyen, montant: p.totalCents / 100 }).getCell('montant').numFmt = '#,##0.00 "€"';
    const t = synth.addRow({ moyen: 'TOTAL', montant: v.totalCents / 100 });
    t.font = { bold: true };
    t.getCell('montant').numFmt = '#,##0.00 "€"';

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ─── Export PDF ─────────────────────────────────────────────────────────

  async pdf(du: string, au: string): Promise<Buffer> {
    const v = await this.lignes(du, au);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, bufferPages: true, info: { Title: `Livre des recettes ${du} - ${au}` } });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const g = 40;
      const d = doc.page.width - 40;
      const cols: Array<{ titre: string; x: number; w: number; align?: 'right' | 'left' }> = [
        { titre: 'Date', x: g + 8, w: 62 },
        { titre: 'N° facture', x: g + 74, w: 86 },
        { titre: 'Client', x: g + 164, w: 140 },
        { titre: 'Nature de la prestation', x: g + 308, w: 210 },
        { titre: 'Mode de règlement', x: g + 522, w: 140 },
        { titre: 'Montant', x: g + 666, w: d - (g + 666) - 8, align: 'right' },
      ];

      const entetePage = () => {
        doc.rect(0, 0, doc.page.width, 5).fill(COULEUR);
        const logo = logoParDefaut();
        if (logo) doc.image(logo, g, 20, { fit: [90, 50] });
        doc.font('Helvetica-Bold').fontSize(18).fillColor(COULEUR).text('Livre des recettes', g, 24, { width: d - g, align: 'right' });
        doc.font('Helvetica').fontSize(9.5).fillColor('#6b7280');
        doc.text(`${this.config.cabinetNom}${this.config.cabinetSiret ? `  •  SIRET ${this.config.cabinetSiret}` : ''}`, g, 48, { width: d - g, align: 'right' });
        doc.text(`Période du ${fr(du)} au ${fr(au)}`, { width: d - g, align: 'right' });
        const y = 88;
        doc.rect(g, y, d - g, 22).fill(COULEUR);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
        for (const c of cols) doc.text(c.titre.toUpperCase(), c.x, y + 7, { width: c.w, align: c.align ?? 'left' });
        return y + 22;
      };

      let y = entetePage();
      doc.page.margins.bottom = 0;
      v.lignes.forEach((l, i) => {
        if (y > doc.page.height - 80) {
          doc.addPage();
          doc.page.margins.bottom = 0;
          y = entetePage();
        }
        if (i % 2 === 1) doc.rect(g, y, d - g, 20).fill('#f3f6f8');
        doc.font('Helvetica').fontSize(8.5).fillColor('#2b2b2b');
        const valeurs = [l.date, l.numeroFacture, l.client, l.reference ? `${l.nature} (${l.reference})` : l.nature, l.moyenLibelle, eur(l.montantCents)];
        cols.forEach((c, k) => doc.text(valeurs[k], c.x, y + 6, { width: c.w, align: c.align ?? 'left', lineBreak: false, ellipsis: true }));
        y += 20;
      });
      if (v.lignes.length === 0) {
        doc.font('Helvetica-Oblique').fontSize(10).fillColor('#6b7280').text('Aucun encaissement sur la période.', g, y + 14);
        y += 34;
      }

      // Totaux
      y += 14;
      if (y > doc.page.height - 60 - 22 * (v.parMoyen.length + 1)) {
        doc.addPage();
        doc.page.margins.bottom = 0;
        y = entetePage() + 14;
      }
      const xt = d - 280;
      for (const p of v.parMoyen) {
        doc.font('Helvetica').fontSize(9.5).fillColor('#2b2b2b').text(p.moyen, xt, y, { width: 170 });
        doc.text(eur(p.totalCents), xt + 170, y, { width: 110, align: 'right' });
        y += 16;
      }
      doc.roundedRect(xt, y + 4, 280, 26, 5).fill(COULEUR);
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff').text(`Total (${v.nombre} encaissement${v.nombre > 1 ? 's' : ''})`, xt + 10, y + 12, { width: 170 });
      doc.text(eur(v.totalCents), xt + 170, y + 12, { width: 100, align: 'right' });

      const pages = doc.bufferedPageRange();
      for (let p = pages.start; p < pages.start + pages.count; p++) {
        doc.switchToPage(p);
        doc.font('Helvetica').fontSize(8).fillColor('#8a94a0').text(`Page ${p + 1} / ${pages.count}  •  Édité le ${DateTime.now().setZone(this.config.cabinetTimezone).toFormat('dd/LL/yyyy HH:mm')}`, g, doc.page.height - 28, {
          width: d - g,
          align: 'center',
          lineBreak: false,
        });
      }
      doc.end();
    });
  }
}

const fr = (iso: string) => DateTime.fromISO(iso).toFormat('dd/LL/yyyy');
