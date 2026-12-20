/**
 * Variables d'environnement des tests d'intégration.
 * DATABASE_URL_TEST doit pointer vers une base DÉDIÉE aux tests : elle est vidée.
 */
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? 'mysql://root:root@127.0.0.1:3306/backend_massage_test';
process.env.NODE_ENV = 'test';
process.env.DISABLE_JOBS = 'true';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.JWT_ADMIN_SECRET = 'test-admin-secret-0123456789-abcdefghijklmnop';
process.env.JWT_CLIENT_SECRET = 'test-client-secret-0123456789-abcdefghijklmnop';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.MAIL_FROM = 'Cabinet <no-reply@example.test>';
process.env.TVA_MODE = 'ASSUJETTI';
process.env.RESERVATION_PAIEMENT_EN_LIGNE = 'true'; // désactivé en prod, mais le code reste couvert
process.env.TVA_TAUX_BPS = '2000';
process.env.OBSERVE_APP_KEY = '';
process.env.DISABLE_THROTTLE = 'true';
process.env.ADMIN_2FA_OBLIGATOIRE = 'false';
process.env.BONS_CADEAUX_EN_LIGNE = 'true'; // les tests couvrent l'achat en ligne // activée explicitement dans securite.e2e-spec.ts
