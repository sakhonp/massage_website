-- AlterTable
ALTER TABLE `Facture` ADD COLUMN `abonnementId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Paiement` ADD COLUMN `abonnementId` VARCHAR(191) NULL,
    MODIFY `moyen` ENUM('CARTE_STRIPE', 'SUR_PLACE', 'BON_CADEAU', 'ABONNEMENT') NOT NULL;

-- AlterTable
ALTER TABLE `Reservation` ADD COLUMN `minutesAbonnement` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `FormuleAbonnement` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(191) NOT NULL,
    `minutes` INTEGER NOT NULL,
    `prixTTCCents` INTEGER NOT NULL,
    `validiteMois` INTEGER NOT NULL DEFAULT 12,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `ordre` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `FormuleAbonnement_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Abonnement` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `formuleId` INTEGER NOT NULL,
    `formuleNom` VARCHAR(191) NOT NULL,
    `minutesTotal` INTEGER NOT NULL,
    `minutesRestantes` INTEGER NOT NULL,
    `prixTTCCents` INTEGER NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `titulaireNom` VARCHAR(191) NOT NULL,
    `titulaireTelephone` VARCHAR(191) NOT NULL,
    `statut` ENUM('EN_ATTENTE', 'ACTIF', 'ANNULE') NOT NULL DEFAULT 'EN_ATTENTE',
    `dateActivation` DATETIME(3) NULL,
    `dateExpiration` DATETIME(3) NULL,
    `annuleLe` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Abonnement_reference_key`(`reference`),
    INDEX `Abonnement_clientId_idx`(`clientId`),
    INDEX `Abonnement_statut_idx`(`statut`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UtilisationAbonnement` (
    `id` VARCHAR(191) NOT NULL,
    `abonnementId` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `minutes` INTEGER NOT NULL,
    `statut` ENUM('DEBITEE', 'RECREDITEE') NOT NULL DEFAULT 'DEBITEE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `recrediteLe` DATETIME(3) NULL,

    UNIQUE INDEX `UtilisationAbonnement_abonnementId_reservationId_key`(`abonnementId`, `reservationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Facture_abonnementId_idx` ON `Facture`(`abonnementId`);

-- CreateIndex
CREATE INDEX `Paiement_abonnementId_idx` ON `Paiement`(`abonnementId`);

-- AddForeignKey
ALTER TABLE `Abonnement` ADD CONSTRAINT `Abonnement_formuleId_fkey` FOREIGN KEY (`formuleId`) REFERENCES `FormuleAbonnement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Abonnement` ADD CONSTRAINT `Abonnement_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UtilisationAbonnement` ADD CONSTRAINT `UtilisationAbonnement_abonnementId_fkey` FOREIGN KEY (`abonnementId`) REFERENCES `Abonnement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UtilisationAbonnement` ADD CONSTRAINT `UtilisationAbonnement_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paiement` ADD CONSTRAINT `Paiement_abonnementId_fkey` FOREIGN KEY (`abonnementId`) REFERENCES `Abonnement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Facture` ADD CONSTRAINT `Facture_abonnementId_fkey` FOREIGN KEY (`abonnementId`) REFERENCES `Abonnement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
