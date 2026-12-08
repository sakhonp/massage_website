import { BadRequestException, Controller, Headers, HttpCode, Logger, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import Stripe from 'stripe';
import { StripeService } from './stripe.service';
import { WebhookService } from './webhook.service';

@Controller('stripe')
@SkipThrottle()
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly stripe: StripeService, private readonly webhooks: WebhookService) {}

  @Post('webhook')
  @HttpCode(200)
  async recevoir(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    if (!signature || !req.rawBody) throw new BadRequestException('Signature manquante');
    let event: Stripe.Event;
    try {
      event = this.stripe.construireEvenement(req.rawBody, signature);
    } catch {
      throw new BadRequestException('Signature invalide');
    }
    // En cas d'erreur, Nest renvoie 500 et Stripe retentera l'envoi plus tard.
    const resultat = await this.webhooks.traiter(event);
    this.logger.log(`Stripe ${event.type} ${event.id} : ${resultat}`);
    return { received: true };
  }
}
