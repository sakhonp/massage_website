import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Length, Matches, MaxLength, Min } from 'class-validator';
import { ModePaiement } from '@prisma/client';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class DisponibilitesQuery {
  @Matches(DATE_REGEX, { message: 'date au format AAAA-MM-JJ' })
  date: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  soinId: number;
}

export class CreerReservationDto {
  @IsInt()
  @Min(1)
  soinId: number;

  @Matches(DATE_REGEX, { message: 'date au format AAAA-MM-JJ' })
  date: string;

  @Matches(HEURE_REGEX, { message: 'heure au format HH:MM' })
  heure: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  nom: string;

  @Transform(lower)
  @IsEmail()
  @MaxLength(191)
  email: string;

  @Transform(trim)
  @Matches(/^\+?[0-9 .()-]{8,20}$/, { message: 'numéro de téléphone invalide' })
  telephone: string;

  @IsBoolean()
  newsletterOptIn: boolean;

  @IsOptional()
  @IsEnum(ModePaiement)
  modePaiement: ModePaiement = ModePaiement.SUR_PLACE;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(32)
  codeCadeau?: string;

  /** Référence d'abonnement (ABO-XXXXXX) : la séance est décomptée de l'abonnement. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^ABO-[A-Z0-9]{6}$/, { message: "référence d'abonnement invalide (format ABO-XXXXXX)" })
  referenceAbonnement?: string;

  @Equals(true, { message: 'Les CGV doivent être acceptées' })
  acceptCgv: boolean;
}

export class AccesReservationDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^RES-\d{6}$/, { message: 'référence invalide' })
  reference: string;

  @Transform(lower)
  @IsEmail()
  @MaxLength(191)
  email: string;
}

export class DeplacerReservationDto {
  @Matches(DATE_REGEX, { message: 'date au format AAAA-MM-JJ' })
  date: string;

  @Matches(HEURE_REGEX, { message: 'heure au format HH:MM' })
  heure: string;
}

export class DateQuery {
  @Matches(DATE_REGEX, { message: 'date au format AAAA-MM-JJ' })
  date: string;
}

export class StatutPaiementQuery {
  @IsString()
  @Matches(/^cs_[A-Za-z0-9_]+$/, { message: 'session_id invalide' })
  session_id: string;
}
