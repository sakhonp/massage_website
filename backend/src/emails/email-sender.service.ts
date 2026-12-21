import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { EmailOutbox, StatutEmail } from '@prisma/client';
import nodemailer, { Transporter } from 'nodemailer';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { genererFacturePdf, logoParDefaut } from '../factures/facture-pdf';
import { PrismaService } from '../prisma/prisma.service';
import { PayloadEmail } from './outbox.service';
import * as T from './templates';

const MAX_TENTATIVES = 8;

/**
 * Envoie les emails de l'outbox. Tourne toutes les 30 s ; un échec SMTP est
 * réessayé avec un délai croissant (1, 2, 4… min) jusqu'à MAX_TENTATIVES.
 * Sans SMTP_HOST (développement), les emails sont seulement journalisés.
 */
@Injectable()
export class EmailSenderService implements OnModuleInit {
  private readonly logger = new Logger(EmailSenderService.name);
  private transporter: Transporter;
  private enCours = false;

  constructor(private readonly prisma: PrismaService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  onModuleInit() {
    if (this.config.brevoApiKey) {
      this.logger.log('Envoi des emails via l’API HTTPS de Brevo');
      return;
    }
    const s = this.config.smtp;
    this.transporter = s.host
      ? nodemailer.createTransport({ host: s.host, port: s.port, secure: s.secure, auth: s.user ? { user: s.user, pass: s.pass } : undefined })
      : nodemailer.createTransport({ jsonTransport: true });
    if (!s.host) this.logger.warn('SMTP_HOST absent : les emails sont affichés dans la console, pas envoyés');
  }

  @Interval(30_000)
  async traiterFile(): Promise<void> {
    if (this.enCours) return;
    this.enCours = true;
    try {
      const now = new Date();
      const lot = await this.prisma.emailOutbox.findMany({
        where: { statut: StatutEmail.EN_ATTENTE, prochainEssai: { lte: now } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      });
      for (const e of lot) {
        // Réservation de l'email (évite un double envoi si deux instances tournent).
        const pris = await this.prisma.emailOutbox.updateMany({
          where: { id: e.id, statut: StatutEmail.EN_ATTENTE, prochainEssai: e.prochainEssai },
          data: { prochainEssai: new Date(Date.now() + 5 * 60_000) },
        });
        if (pris.count === 1) await this.envoyer(e);
      }
    } finally {
      this.enCours = false;
    }
  }

  private async envoyer(e: EmailOutbox) {
    try {
      const { sujet, texte, html, pieces } = await this.construire(e);
      if (this.config.brevoApiKey) {
        await this.envoyerViaBrevo(e.destinataire, sujet, texte, html, pieces ?? []);
        await this.prisma.emailOutbox.update({ where: { id: e.id }, data: { statut: StatutEmail.ENVOYE, envoyeLe: new Date(), tentatives: { increment: 1 } } });
        return;
      }
      const logo = logoParDefaut();
      await this.transporter.sendMail({
        from: this.config.smtp.from,
        to: e.destinataire,
        ...(this.config.cabinetEmail ? { replyTo: this.config.cabinetEmail } : {}),
        subject: sujet,
        text: texte,
        html,
        attachments: [
          ...(pieces ?? []),
          // Logo affiché dans le corps de l'email (cid), sans dépendre d'une image hébergée.
          ...(logo ? [{ filename: 'logo.png', path: logo, cid: T.LOGO_CID }] : []),
        ],
      });
      if (!this.config.smtp.host) {
        // Développement sans SMTP : l'email est affiché dans la console au lieu d'être envoyé.
        this.logger.log(`[email non envoyé] ${e.type} → ${e.destinataire}\n  Sujet : ${sujet}\n  ${texte.split('\n').filter(Boolean).join('\n  ')}${pieces?.length ? `\n  Pièce jointe : ${pieces.map((x) => x.filename).join(', ')}` : ''}`);
      }
      await this.prisma.emailOutbox.update({ where: { id: e.id }, data: { statut: StatutEmail.ENVOYE, envoyeLe: new Date(), tentatives: { increment: 1 } } });
    } catch (err) {
      const tentatives = e.tentatives + 1;
      const abandon = tentatives >= MAX_TENTATIVES;
      this.logger.error(`Email ${e.type} ${e.id} : échec ${tentatives}/${MAX_TENTATIVES} - ${(err as Error).message}`);
      await this.prisma.emailOutbox.update({
        where: { id: e.id },
        data: {
          tentatives,
          derniereErreur: (err as Error).message.slice(0, 2000),
          statut: abandon ? StatutEmail.ECHEC : StatutEmail.EN_ATTENTE,
          prochainEssai: new Date(Date.now() + 2 ** (tentatives - 1) * 60_000),
        },
      });
    }
  }

  /**
   * Envoi par l'API HTTPS de Brevo (https://developers.brevo.com) : utilisé quand
   * l'hébergeur bloque le SMTP sortant (Railway, offre Hobby). L'expéditeur de
   * MAIL_FROM doit être un expéditeur validé dans le compte Brevo.
   */
  private async envoyerViaBrevo(to: string, sujet: string, texte: string, html: string, pieces: Array<{ filename: string; content: Buffer }>) {
    const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(this.config.smtp.from);
    const sender = m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: this.config.smtp.from.trim() };
    // Pas de pièce jointe « inline » via l'API : le logo est chargé depuis le site.
    const htmlFinal = html.split(`cid:${T.LOGO_CID}`).join(`${this.config.frontendUrl}/logo.png`);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': this.config.brevoApiKey!, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        ...(this.config.cabinetEmail ? { replyTo: { email: this.config.cabinetEmail } } : {}),
        subject: sujet,
        htmlContent: htmlFinal,
        textContent: texte,
        ...(pieces.length ? { attachment: pieces.map((p) => ({ name: p.filename, content: p.content.toString('base64') })) } : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 500);
      throw new Error(`Brevo API ${res.status} : ${detail}`);
    }
  }

  private async construire(e: EmailOutbox): Promise<T.EmailRendu & { pieces?: Array<{ filename: string; content: Buffer }> }> {
    const ctx: T.Contexte = {
      cabinetNom: this.config.cabinetNom,
      cabinetAdresse: this.config.cabinetAdresse,
      cabinetEmail: this.config.cabinetEmail,
      cabinetTelephone: this.config.cabinetTelephone,
      frontendUrl: this.config.frontendUrl,
      zone: this.config.cabinetTimezone,
    };
    const p = e.payload as PayloadEmail;
    switch (e.type) {
      case 'RESERVATION_CONFIRMEE':
        return T.reservationConfirmee(await this.prisma.reservation.findUniqueOrThrow({ where: { id: p.reservationId } }), ctx);
      case 'RESERVATION_DEPLACEE':
        return T.reservationDeplacee(await this.prisma.reservation.findUniqueOrThrow({ where: { id: p.reservationId } }), ctx);
      case 'RESERVATION_ANNULEE':
        return T.reservationAnnulee(await this.prisma.reservation.findUniqueOrThrow({ where: { id: p.reservationId } }), ctx);
      case 'BON_CADEAU_DESTINATAIRE':
        return T.bonCadeauDestinataire(await this.prisma.bonCadeau.findUniqueOrThrow({ where: { id: p.bonCadeauId } }), ctx);
      case 'ABONNEMENT_DEMANDE':
        return T.abonnementDemande(await this.prisma.abonnement.findUniqueOrThrow({ where: { id: p.abonnementId } }), ctx);
      case 'ABONNEMENT_ACTIVE':
        return T.abonnementActive(await this.prisma.abonnement.findUniqueOrThrow({ where: { id: p.abonnementId } }), ctx);
      case 'ALERTE_SECURITE':
        return T.alerteSecurite({ compte: p.compte ?? '', ip: p.ip ?? 'inconnue', userAgent: p.userAgent, date: p.date ?? e.createdAt.toISOString() }, ctx);
      case 'ALERTE_CONNEXION':
        return T.alerteConnexion({ compte: p.compte ?? '', ip: p.ip ?? 'inconnue', userAgent: p.userAgent, date: p.date ?? e.createdAt.toISOString() }, ctx);
      case 'PRATICIEN_RESERVATION':
        return T.praticienReservation(
          await this.prisma.reservation.findUniqueOrThrow({ where: { id: p.reservationId }, include: { client: { select: { email: true } } } }),
          p.evenement ?? 'NOUVELLE',
          ctx,
        );
      case 'PRATICIEN_ABONNEMENT':
        return T.praticienAbonnement(
          await this.prisma.abonnement.findUniqueOrThrow({ where: { id: p.abonnementId }, include: { client: { select: { email: true } } } }),
          ctx,
        );
      case 'FACTURE': {
        const f = await this.prisma.facture.findUniqueOrThrow({ where: { id: p.factureId }, include: { paiement: { select: { moyen: true } } } });
        const pdf = await genererFacturePdf(f, {
          nom: this.config.cabinetNom,
          adresse: this.config.cabinetAdresse,
          siret: this.config.cabinetSiret,
          tvaIntra: this.config.cabinetTvaIntra,
          email: this.config.cabinetEmail,
          telephone: this.config.cabinetTelephone,
          timezone: this.config.cabinetTimezone,
        });
        return { ...T.facture(f, ctx), pieces: [{ filename: `${f.numero}.pdf`, content: pdf }] };
      }
      default:
        throw new Error(`Type d'email inconnu : ${e.type}`);
    }
  }
}
