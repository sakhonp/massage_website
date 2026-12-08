-- AlterTable
ALTER TABLE `Admin` ADD COLUMN `echecsConnexion` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `nom` VARCHAR(191) NULL,
    ADD COLUMN `totpActif` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `totpDernierPas` INTEGER NULL,
    ADD COLUMN `totpSecret` TEXT NULL,
    ADD COLUMN `totpSecretEnAttente` TEXT NULL,
    ADD COLUMN `verrouilleJusqua` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `ConnexionAdmin` (
    `id` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(191) NOT NULL,
    `userAgent` VARCHAR(400) NULL,
    `succes` BOOLEAN NOT NULL,
    `motif` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ConnexionAdmin_createdAt_idx`(`createdAt`),
    INDEX `ConnexionAdmin_adminId_succes_ip_idx`(`adminId`, `succes`, `ip`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JournalAction` (
    `id` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `cible` VARCHAR(191) NULL,
    `details` JSON NULL,
    `ip` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `JournalAction_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ConnexionAdmin` ADD CONSTRAINT `ConnexionAdmin_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JournalAction` ADD CONSTRAINT `JournalAction_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
