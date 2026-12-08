-- CreateTable
CREATE TABLE `Cabinet` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `nom` VARCHAR(191) NOT NULL,
    `timezone` VARCHAR(191) NOT NULL DEFAULT 'Europe/Paris',
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlageOuverture` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `jourSemaine` INTEGER NOT NULL,
    `debutMinutes` INTEGER NOT NULL,
    `finMinutes` INTEGER NOT NULL,

    INDEX `PlageOuverture_jourSemaine_idx`(`jourSemaine`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BattementJour` (
    `jourSemaine` INTEGER NOT NULL,
    `minutes` INTEGER NOT NULL,

    PRIMARY KEY (`jourSemaine`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreneauBloque` (
    `id` VARCHAR(191) NOT NULL,
    `debut` DATETIME(3) NOT NULL,
    `fin` DATETIME(3) NOT NULL,
    `motif` VARCHAR(255) NULL,
    `adminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CreneauBloque_debut_fin_idx`(`debut`, `fin`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Soin` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(191) NOT NULL,
    `categorie` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(191) NOT NULL,
    `dureeMinutes` INTEGER NOT NULL,
    `prixTTCCents` INTEGER NOT NULL,
    `description` TEXT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `ordre` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Soin_slug_key`(`slug`),
    INDEX `Soin_actif_categorie_idx`(`actif`, `categorie`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Client` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(191) NOT NULL,
    `telephone` VARCHAR(191) NOT NULL,
    `newsletterOptIn` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Client_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Reservation` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `soinId` INTEGER NOT NULL,
    `soinNom` VARCHAR(191) NOT NULL,
    `dureeSoinMinutes` INTEGER NOT NULL,
    `battementMinutes` INTEGER NOT NULL,
    `debut` DATETIME(3) NOT NULL,
    `fin` DATETIME(3) NOT NULL,
    `finBlocage` DATETIME(3) NOT NULL,
    `contactNom` VARCHAR(191) NOT NULL,
    `contactTelephone` VARCHAR(191) NOT NULL,
    `prixTTCCents` INTEGER NOT NULL,
    `montantBonCents` INTEGER NOT NULL DEFAULT 0,
    `resteAPayerCents` INTEGER NOT NULL,
    `modePaiement` ENUM('EN_LIGNE', 'SUR_PLACE') NOT NULL,
    `statut` ENUM('EN_ATTENTE', 'PAYE', 'ANNULEE') NOT NULL DEFAULT 'EN_ATTENTE',
    `expireLe` DATETIME(3) NULL,
    `stripeSessionId` VARCHAR(191) NULL,
    `payeLe` DATETIME(3) NULL,
    `annuleLe` DATETIME(3) NULL,
    `annulePar` ENUM('CLIENT', 'ADMIN', 'SYSTEME') NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Reservation_reference_key`(`reference`),
    UNIQUE INDEX `Reservation_stripeSessionId_key`(`stripeSessionId`),
    INDEX `Reservation_statut_debut_idx`(`statut`, `debut`),
    INDEX `Reservation_debut_finBlocage_idx`(`debut`, `finBlocage`),
    INDEX `Reservation_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BonCadeau` (
    `id` VARCHAR(191) NOT NULL,
    `referenceAchat` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NULL,
    `montantInitialCents` INTEGER NOT NULL,
    `soldeCents` INTEGER NOT NULL,
    `dateExpiration` DATETIME(3) NULL,
    `message` TEXT NULL,
    `acheteurNom` VARCHAR(191) NOT NULL,
    `acheteurEmail` VARCHAR(191) NOT NULL,
    `destinataireNom` VARCHAR(191) NOT NULL,
    `destinataireEmail` VARCHAR(191) NOT NULL,
    `statut` ENUM('EN_ATTENTE', 'PAYE', 'ANNULE') NOT NULL DEFAULT 'EN_ATTENTE',
    `stripeSessionId` VARCHAR(191) NULL,
    `payeLe` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BonCadeau_referenceAchat_key`(`referenceAchat`),
    UNIQUE INDEX `BonCadeau_code_key`(`code`),
    UNIQUE INDEX `BonCadeau_stripeSessionId_key`(`stripeSessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UtilisationBon` (
    `id` VARCHAR(191) NOT NULL,
    `bonCadeauId` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `montantCents` INTEGER NOT NULL,
    `statut` ENUM('RESERVEE', 'DEBITEE', 'LIBEREE') NOT NULL DEFAULT 'RESERVEE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `debiteLe` DATETIME(3) NULL,
    `libereLe` DATETIME(3) NULL,

    INDEX `UtilisationBon_bonCadeauId_statut_idx`(`bonCadeauId`, `statut`),
    UNIQUE INDEX `UtilisationBon_bonCadeauId_reservationId_key`(`bonCadeauId`, `reservationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Paiement` (
    `id` VARCHAR(191) NOT NULL,
    `moyen` ENUM('CARTE_STRIPE', 'SUR_PLACE', 'BON_CADEAU') NOT NULL,
    `montantCents` INTEGER NOT NULL,
    `reservationId` VARCHAR(191) NULL,
    `bonCadeauId` VARCHAR(191) NULL,
    `stripePaymentIntentId` VARCHAR(191) NULL,
    `valideParAdminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Paiement_stripePaymentIntentId_key`(`stripePaymentIntentId`),
    INDEX `Paiement_reservationId_idx`(`reservationId`),
    INDEX `Paiement_bonCadeauId_idx`(`bonCadeauId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CompteurFacture` (
    `annee` INTEGER NOT NULL,
    `dernier` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`annee`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Facture` (
    `id` VARCHAR(191) NOT NULL,
    `numero` VARCHAR(191) NOT NULL,
    `annee` INTEGER NOT NULL,
    `sequence` INTEGER NOT NULL,
    `paiementId` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NULL,
    `bonCadeauId` VARCHAR(191) NULL,
    `libelle` VARCHAR(191) NOT NULL,
    `clientNom` VARCHAR(191) NOT NULL,
    `clientEmail` VARCHAR(191) NOT NULL,
    `prestationTTCCents` INTEGER NOT NULL,
    `deductionBonCents` INTEGER NOT NULL DEFAULT 0,
    `tauxTvaBps` INTEGER NOT NULL,
    `montantHTCents` INTEGER NOT NULL,
    `montantTVACents` INTEGER NOT NULL,
    `montantTTCCents` INTEGER NOT NULL,
    `mentionTva` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Facture_numero_key`(`numero`),
    UNIQUE INDEX `Facture_paiementId_key`(`paiementId`),
    INDEX `Facture_reservationId_idx`(`reservationId`),
    INDEX `Facture_bonCadeauId_idx`(`bonCadeauId`),
    UNIQUE INDEX `Facture_annee_sequence_key`(`annee`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StripeEvent` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `traiteLe` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailOutbox` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `destinataire` VARCHAR(191) NOT NULL,
    `payload` JSON NOT NULL,
    `statut` ENUM('EN_ATTENTE', 'ENVOYE', 'ECHEC') NOT NULL DEFAULT 'EN_ATTENTE',
    `tentatives` INTEGER NOT NULL DEFAULT 0,
    `prochainEssai` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `derniereErreur` TEXT NULL,
    `envoyeLe` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EmailOutbox_statut_prochainEssai_idx`(`statut`, `prochainEssai`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Admin` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Admin_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CreneauBloque` ADD CONSTRAINT `CreneauBloque_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_soinId_fkey` FOREIGN KEY (`soinId`) REFERENCES `Soin`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UtilisationBon` ADD CONSTRAINT `UtilisationBon_bonCadeauId_fkey` FOREIGN KEY (`bonCadeauId`) REFERENCES `BonCadeau`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UtilisationBon` ADD CONSTRAINT `UtilisationBon_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paiement` ADD CONSTRAINT `Paiement_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paiement` ADD CONSTRAINT `Paiement_bonCadeauId_fkey` FOREIGN KEY (`bonCadeauId`) REFERENCES `BonCadeau`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paiement` ADD CONSTRAINT `Paiement_valideParAdminId_fkey` FOREIGN KEY (`valideParAdminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Facture` ADD CONSTRAINT `Facture_paiementId_fkey` FOREIGN KEY (`paiementId`) REFERENCES `Paiement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Facture` ADD CONSTRAINT `Facture_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Facture` ADD CONSTRAINT `Facture_bonCadeauId_fkey` FOREIGN KEY (`bonCadeauId`) REFERENCES `BonCadeau`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
