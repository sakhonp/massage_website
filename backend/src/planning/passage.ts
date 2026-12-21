/**
 * « Passage » au salon pour acheter un bon cadeau : un rendez-vous court (15 min),
 * gratuit à la réservation, qui peut se glisser dans la pause (battement) entre
 * deux massages. Il est suivi de 5 min de marge (retard, client qui se perd).
 */
export const CATEGORIE_PASSAGE = 'Achat bon cadeau';
export const BATTEMENT_PASSAGE_MINUTES = 5;

export const estPassage = (soin: { categorie: string }): boolean => soin.categorie === CATEGORIE_PASSAGE;
