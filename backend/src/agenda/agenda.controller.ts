import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Inject } from '@nestjs/common';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { AdminGuard, AdminId, Ctx } from '../auth/guards';
import type { ContexteRequete } from '../auth/journal.service';
import { JournalService } from '../auth/journal.service';
import { AgendaService } from './agenda.service';

/** Flux public, protégé par le seul secret de l'URL (comme l'« adresse secrète » de Google Agenda). */
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agenda: AgendaService) {}

  @Get(':fichier')
  async flux(@Param('fichier') fichier: string, @Res() res: Response) {
    const jeton = fichier.endsWith('.ics') ? fichier.slice(0, -4) : '';
    const ics = await this.agenda.flux(jeton);
    if (!ics) throw new NotFoundException();
    res
      .status(200)
      .set({
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="rendez-vous.ics"',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex',
      })
      .send(ics);
  }
}

@Controller('admin/agenda')
@UseGuards(AdminGuard)
export class AdminAgendaController {
  constructor(
    private readonly agenda: AgendaService,
    private readonly journal: JournalService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private url(req: Request, jeton: string | null) {
    if (!jeton) return { url: null };
    const base = this.config.apiPublicUrl ?? `${req.protocol}://${req.get('host')}`;
    return { url: `${base}/api/agenda/${jeton}.ics` };
  }

  @Get()
  async lire(@Req() req: Request) {
    return this.url(req, await this.agenda.jetonActuel());
  }

  /** Crée l'URL, ou la remplace (l'ancienne cesse immédiatement de fonctionner). */
  @Post()
  @HttpCode(200)
  async regenerer(@Req() req: Request, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    const jeton = await this.agenda.regenerer();
    await this.journal.ajouter({ adminId, action: 'AGENDA_URL_GENEREE', ctx });
    return this.url(req, jeton);
  }

  @Delete()
  @HttpCode(200)
  async desactiver(@AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    await this.agenda.desactiver();
    await this.journal.ajouter({ adminId, action: 'AGENDA_DESACTIVE', ctx });
    return { url: null };
  }
}
