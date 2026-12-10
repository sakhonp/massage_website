-- AlterTable
ALTER TABLE `Admin` ADD COLUMN `confianceVersion` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `Cabinet` ADD COLUMN `agendaJeton` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Cabinet_agendaJeton_key` ON `Cabinet`(`agendaJeton`);

