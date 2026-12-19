import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { creerApp } from './helpers';

describe('CORS', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.CORS_ORIGINS = 'https://site.workers.dev/';
    ({ app, prisma } = await creerApp());
  });
  afterAll(async () => {
    delete process.env.CORS_ORIGINS;
    await prisma.$disconnect();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('autorise le front déclaré, même avec un point final ou un « / » mal saisi', async () => {
    for (const origin of ['https://site.workers.dev', 'https://site.workers.dev.', 'https://SITE.workers.dev']) {
      const res = await http().get('/api/health').set('Origin', origin).expect(200);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    }
  });

  it('refuse un autre site', async () => {
    const res = await http().get('/api/health').set('Origin', 'https://pirate.example').expect(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
